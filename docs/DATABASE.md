# Database ба migrations

Canonical schema history нь `supabase/migrations/` доторх timestamp-тай SQL.
Supabase CLI `2.122.0` dev dependency-д яг хувилбараар pin хийсэн. Local
workflow: [LOCAL-DATABASE](LOCAL-DATABASE.md).

## Existing SQL-ийг migrations болгосон нь

Өмнөх 23 SQL эх файлыг `supabase/legacy/`-д хадгалж, migration-д дараах дарааллаар бүртгэсэн.

1. Base setup, photo/breed/AI/listing upgrades.
2. Admin, production hardening, v49 → v52 → v53 → v54 → v55.
3. v89 booking exclusion → v96 normalization → v98 browser trust.
4. v99 pre/post → v100 joined reminders → v102 rate limits → v103 jobs.
5. v103 scheduler-ийн opt-in migration.

Historical source → canonical migration mapping/checksum нь
`supabase/legacy-sql-manifest.json`. [Архивын SQL](../supabase/legacy/) нь
өмнөх release болон audit-ын лавлагаа. Эх SQL-ийг өөрчлөхгүй. Imported
migration-ууд `migration-lock.json`-д checksum-тай. Line-ending ялгааг normalize
хийнэ. CI нь өмнөх Git commit дахь migrations-ийг давхар тулгаж edit/delete-ийг
хориглоно; шинэ forward migration нэмэх шаардлагатай.

Migration түүхийг хоосон локал Supabase PostgreSQL 17 дээр replay хийж,
pgTAP шалгалтаар баталгаажуулсан. GitHub CI шинээр үүсгэсэн локал stack дээр
үүнийг давтана. Production schema-тай тулгах ажлыг тусад нь хийнэ.

## Шинэ өөрчлөлт

Schema, RLS/grants, RPC, trigger, constraint, index, reference-data өөрчлөлт
бүгд шинэ migration болно. Application-ийн ердийн хэрэглэгчийн INSERT/UPDATE нь
schema migration биш. Нууц key, production user data нь migrations/seed-д орохгүй.

```powershell
npm run db:new -- add_example_feature
```

Үүссэн `supabase/migrations/<timestamp>_add_example_feature.sql`-д SQL бич.
Local Studio-оор public schema зассан бол `npm run db:diff -- describe_change`
ашиглаад generated SQL-ээ review хийнэ. Schema diff нь өгөгдлийн INSERT/UPDATE
эсвэл Vault зэрэг external configuration-ийг автоматаар capture хийхгүй;
Auth/Storage custom policy/trigger болон reference-data өөрчлөлтөө SQL migration-д
тусад нь бичиж шалгана.

```powershell
npm run db:check; if ($LASTEXITCODE -ne 0) { throw 'Migration check failed' }
npm run db:migrate; if ($LASTEXITCODE -ne 0) { throw 'Local migration failed' }
npm run db:reset; if ($LASTEXITCODE -ne 0) { throw 'Fresh replay failed' }
npm run db:test; if ($LASTEXITCODE -ne 0) { throw 'Database tests failed' }
```

`db:reset` local өгөгдлийг устгана. Хэрэгтэй local data-гаа нөөцөлсний дараа
fresh replay хийхдээ хэрэглэ. Applied migration-ийг өөрчлөхгүй; асуудлыг шинэ
forward migration-ээр засна.

## Existing production DB

Энэ шинэ migration history-г existing production DB дээр шууд `db push`,
`db reset`, эсвэл архивын SQL-ийг цувуулан ажиллуулж болохгүй. Локал код
production DB-д холбогдохгүй учраас `db pull`/production dump ч ажиллуулахгүй.

Production baseline/history reconciliation нь тусдаа manual release ажил:
Supabase Dashboard-оос owner schema/grants/RLS/functions/triggers-ийн metadata
экспорт гаргаж, production data-гүйгээр repository history-тай review хийнэ.
Яг аль migration аль хэдийн хэрэгжсэнийг нотолж байж ledger-ийг тусад нь
тааруулна. Тэр хүртэл зөвхөн шинэ, review хийсэн шаардлагатай migration-ийг
SQL Editor-д гараар ажиллуулж, version/checksum/гүйцэтгэгчийг бүртгэнэ.
CI/Vercel нь production migration автоматаар ажиллуулахгүй.

Scheduler migration нь default/local replay үед HTTP cron нэмэхгүй. Production
operator зориуд `SET app.mur_environment = 'production'` хийж, Vault secrets
бэлдсэн session-д тухайн SQL-ийг ажиллуулна. Local DB production worker URL руу
хүсэлт явуулах хуваарьгүй байна. Vault secret-ийн утгыг SQL файлд бичихгүй.

Production migration-ийн өмнө managed backup/restore боломж болон staging
үр дүнг шалгана. Vercel code rollback нь DB migration/data-г буцаахгүй.

### v99 release-ийн дараалал

1. Код deploy хийхээс өмнө [v99 pre-deploy SQL](../supabase/legacy/supabase-race-condition-hardening-v99.sql)-ийг Supabase SQL Editor-д ажиллуулна.
2. Vercel deploy амжилттай болсны дараа [v99 post-deploy SQL](../supabase/legacy/supabase-race-condition-hardening-v99-postdeploy.sql)-ийг ажиллуулна.
3. [Read-only audit](../audits/race-condition-v99-readonly.sql)-аар давхардсан идэвхтэй цаг, давхар зөвшөөрсөн үрчлэлт, давхцсан асаргааны захиалга тус бүр 0 байгааг шалгана.

`Get-Content ... | Set-Clipboard` нь SQL текстийг хуулна. Ажиллуулахдаа Supabase Dashboard → SQL Editor → Run ашиглана.

## Саналд хариу авах хаяг (2027-01-02)

`20270102063156_feedback_reply_contact.sql` нь **pre-deploy**, production дээр 2027-01-02-нд ажилласан, дахин ажиллуулахгүй. `site_feedback`-д хоосон байж болох `contact` багана нэмнэ, одоо байгаа мөр, эрхийг өөрчлөхгүй. Шинэ код SQL-ээс өмнө гарвал админы саналын жагсаалт ачаалагдахгүй. Хуучин код SQL-ийн дараа хэвийн ажиллана. Шалгалт (`true` гарна):

```sql
select exists (select 1 from information_schema.columns where table_schema='public' and table_name='site_feedback' and column_name='contact') as contact_ready;
```

## Имэйлээс нэр үүсгэхгүй (2027-01-02)

`20261231170337_stop_naming_profiles_after_email.sql` нь **pre-deploy**, production дээр 2027-01-02-нд ажилласан, дахин ажиллуулахгүй. Зөвхөн `handle_new_user_profile()` функцийг солино, одоо байгаа мөрийг өөрчлөхгүй. Хуучин код энэ SQL-ийн дараа хэвийн ажиллана: хоосон нэр «МӨР хэрэглэгч» гэж харагдана. Ажиллуулсны дараах шалгалт (`true` гарна):

```sql
select pg_get_functiondef('public.handle_new_user_profile()'::regprocedure) not like '%split_part%' as email_name_removed;
```

## Утасны мэдэгдэл (2026-12-25)

`20261225153347_account_push_alerts.sql` нь **pre-deploy**, production дээр 2026-12-26-нд ажилласан, дахин ажиллуулахгүй. Шинэ код `push_subscriptions.alerts_user_id` баганыг уншдаг тул SQL-ээс өмнө нийтэлбэл push бүртгэл, түүний төлөв ажиллахгүй. Хуучин код энэ SQL-ийн дараа хэвийн ажиллана: шинэ төрлийн ажил зөвхөн хүн мэдэгдлээ асаасны дараа үүснэ. Кодыг буцаахад багана, trigger-ийг үлдээж болно.

## Push status болон volunteer COUNT rollout (2026-11-07)

Шинэ migration: `supabase/migrations/20261106155501_volunteer_district_counts.sql`.
Энэ нь **pre-deploy**: `get_volunteer_count(text)` RPC болон district index-ийг
шинэ код deploy хийхээс өмнө production дээр гараар хэрэглэнэ. Одоо байгаа RLS,
волонтерын мөрүүд болон push subscription ownership дүрмүүдийг өөрчлөхгүй.
RPC нь `SECURITY INVOKER` тул дуудсан role-ийн SELECT/RLS эрхийг мөрдөнө.

1. Local шалгалт: `npm run db:check`, `npm run db:reset`, `npm run db:test`.
   `db:reset` нь local өгөгдлийг устгадаг тул хэрэгтэй local data-гаа эхлээд нөөцөл.
2. Production backup-аа баталсны дараа **зөвхөн шинэ SQL файлыг** Supabase Dashboard
   → SQL Editor-д paste хийж **Run** дарна. Imported migration түүхийг дахин тоглуулахгүй.
   Local CLI/app-ийг production DB-д холбохгүй; `db push --linked` ашиглахгүй.
3. SQL амжилттай болсны дараа typecheck/lint/test/build тэнцсэн кодыг push/deploy хийнэ.
4. Deploy-ийн дараа дүүрэг сонгоход тоо RPC-ээс ирж, `/rest/v1/volunteers` мөрүүд
   бөөнөөр татагдахгүйг шалга. Migration байхгүй үед UI худал 0 харуулахгүй,
   алдаа болон дахин оролдох үйлдэл харуулна; full-table fallback байхгүй.

```powershell
Set-Location 'D:\Mur\mur-mvp'
Get-Content -LiteralPath '.\supabase\migrations\20261106155501_volunteer_district_counts.sql' -Raw | Set-Clipboard
```

Энэ команд SQL-ийг **зөвхөн хуулна**, ажиллуулахгүй.

Push төлөв шалгах шинэ `POST /api/push-subscriptions/status` нь read-only.
Endpoint дангаараа ownership биш: bounded JSON body дахь одоогийн browser-ийн
keys-ийг хадгалсан keys-тэй тулгана. Account-тай холбогдсон subscription-д
Supabase-аар шалгасан ижил account заавал хэрэгтэй. Guest/өөр account-д эзэмшигч,
district, key-үүдийг задлахгүй; зөвхөн boolean төлөв буцаана. Proof нь URL/log/response-д
орохгүй. Шинэ public status route-д тусдаа IP болон verified-user rate limit бий.
Одоо байгаа authenticated GET нь хуучин client-үүдийн нийцэлд хэвээр.

Rollback: өмнөх Vercel deployment руу кодыг буцааж болно. Энэ migration нь нэмэлт
RPC/index л үүсгэдэг тул rollback хийхдээ production function/index-ийг устгах шаардлагагүй.

## “Би харсан” газрын зургийн цэг, огноо цаг

**Pre-deploy migration:** `supabase/migrations/20261107110000_optional_sighting_location_time.sql`.
Харсан байршлын цэг болон огноо цаг хоёулаа заавал биш. Хуучин мөрүүд өөрчлөгдөхгүй.
Нийтэлсэн цэг, харсан цаг нь тухайн зарын мэдээллийг унших эрхтэй хүмүүст харагдана;
мэдээлэл илгээсэн хүний ID-н эрх өөрчлөгдөхгүй.

1. Production backup-аа баталгаажуулсны дараа зөвхөн дээрх шинэ migration-ийг
   Supabase Dashboard → SQL Editor-д гараар ажиллуулна. Migration-ийн түүхийг дахин ажиллуулахгүй.
2. Migration амжилттай болсны дараа шинэ кодыг deploy хийнэ.
3. Хоосон цэг, цагтай болон цэг, цаг бөглөсөн мэдээллийг шалгана. Хэрэв deploy-ийг
   буцаавал хуучин RPC хэвээр ажиллана; шинэ багануудыг устгах шаардлагагүй.
