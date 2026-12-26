import { NextResponse } from 'next/server';
import { readJsonBody, jsonBodyErrorResponse } from '../../../../lib/requestJson';
import { limitIpRequest, limitUserRequest } from '../../../../lib/apiRateLimit';
import { requireRequestUser } from '../../../../lib/serverAuth';
import { parsePushIdentity } from '../../../../lib/pushSubscriptionIdentity';
import { canUpdatePushSubscription } from '../../../../lib/pushOwnership';
import { reportError } from '../../../../lib/errorTracking';

const headers = { 'Cache-Control': 'no-store' };
const answer = (body: Record<string, unknown>, status = 200) => NextResponse.json(body, { status, headers });

/** Turns sighting and chat alerts on or off for one device of the signed-in person. */
export async function POST(request: Request) {
  try {
    const ipLimit = await limitIpRequest(request, 'push-alerts');
    if (ipLimit) return ipLimit;
    const { user, admin } = await requireRequestUser(request);
    const userLimit = await limitUserRequest('push-alerts', user.id, admin);
    if (userLimit) return userLimit;
    const body = await readJsonBody(request, { requireJsonContentType: true });
    const identity = parsePushIdentity(body);
    if (!identity || typeof body.enabled !== 'boolean') return answer({ error: 'Push бүртгэлийн мэдээлэл буруу байна.' }, 400);
    const { endpoint, keys } = identity;

    const { data: existing, error: findError } = await admin.from('push_subscriptions')
      .select('id,district,user_id,alerts_user_id,keys').eq('endpoint', endpoint).maybeSingle();
    if (findError) throw findError;
    if (existing && !canUpdatePushSubscription(existing, user.id, keys)) return answer({ error: 'Push бүртгэлийг шинэчлэх эрхгүй байна.' }, 403);

    if (!body.enabled) {
      if (!existing?.alerts_user_id) return answer({ alerts: false });
      const table = admin.from('push_subscriptions');
      // Keep the row only while a district alert or vaccine reminder still needs it.
      const change = existing.district || existing.user_id ? table.update({ alerts_user_id: null }) : table.delete();
      const { error } = await change.eq('id', existing.id).eq('alerts_user_id', user.id);
      if (error) throw error;
      return answer({ alerts: false });
    }
    if (existing) {
      // Compare-and-set: a concurrent claim must not be overwritten.
      let query = admin.from('push_subscriptions').update({ alerts_user_id: user.id }).eq('id', existing.id).eq('keys', JSON.stringify(existing.keys));
      query = existing.user_id ? query.eq('user_id', existing.user_id) : query.is('user_id', null);
      query = existing.alerts_user_id ? query.eq('alerts_user_id', existing.alerts_user_id) : query.is('alerts_user_id', null);
      const { data, error } = await query.select('id');
      if (error) throw error;
      if (!data?.length) return answer({ error: 'Бүртгэл өөрчлөгдсөн. Дахин оролдоно уу.' }, 409);
    } else {
      const { error } = await admin.from('push_subscriptions').insert({ endpoint, keys, alerts_user_id: user.id });
      if (error?.code === '23505') return answer({ error: 'Дахин оролдоно уу.' }, 409);
      if (error) throw error;
    }
    return answer({ alerts: true });
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHORIZED') return answer({ error: 'Нэвтрэх шаардлагатай.' }, 401);
    const bodyError = jsonBodyErrorResponse(error);
    if (bodyError) { bodyError.headers.set('Cache-Control', 'no-store'); return bodyError; }
    reportError(error, { area: 'backend', operation: 'push-alerts' });
    return answer({ error: 'Мэдэгдлийн тохиргоог хадгалж чадсангүй.' }, 503);
  }
}
