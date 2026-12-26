import { NextResponse } from 'next/server';
import { limitIpRequest, limitServiceRequest, limitUserRequest } from '../../../../lib/apiRateLimit';
import { scheduleBackgroundJobs } from '../../../../lib/backgroundJobs';
import { reportError } from '../../../../lib/errorTracking';
import { requireRequestUser } from '../../../../lib/serverAuth';

export const maxDuration = 60;
const headers = { 'Cache-Control': 'no-store' };

/** Chat messages go straight to the database, so the sender wakes the push worker. The database chose the recipient. */
export async function POST(request: Request) {
  const limited = await limitIpRequest(request, 'message-push');
  if (limited) return limited;
  try {
    const { user, admin } = await requireRequestUser(request);
    const userLimit = await limitUserRequest('message-push', user.id, admin);
    if (userLimit) return userLimit;
    const { data, error } = await admin.from('background_jobs').select('id')
      .eq('kind', 'account-push').eq('status', 'pending').limit(1);
    if (error) throw error;
    if (data?.length) {
      const serviceLimit = await limitServiceRequest('message-push');
      if (serviceLimit) return serviceLimit;
      scheduleBackgroundJobs(true);
    }
    // Says nothing about whether the other person has alerts on.
    return NextResponse.json({ accepted: true }, { status: 202, headers });
  } catch (error) {
    if (error instanceof Error && error.message === 'UNAUTHORIZED') return NextResponse.json({ error: 'Нэвтрэх шаардлагатай.' }, { status: 401, headers });
    reportError(error, { area: 'backend', operation: 'message-push-wake' });
    return NextResponse.json({ error: 'Мэдэгдэл илгээх ажил түр боломжгүй байна.' }, { status: 503, headers });
  }
}
