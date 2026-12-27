# МӨР · Claude Code-д зориулсан заавар

МӨР нь Монголд алдсан, олдсон амьтны мэдээллийг нэг дор цуглуулж, эзнийг нь олоход тусалдаг PWA. Эзэн зар тавина → хүмүүс холбоос эсвэл QR постер хуваалцана → харсан хүн мэдээлнэ → эзэн холбогдож зарыг хаана. Мөн үрчлүүлэх, асрах, эмнэлэг хайх, эрүүл мэндийн бүртгэл, чат, AI зөвлөхтэй.

## Шинэ чат эхлэхэд

1. Хэрэглэгчид монголоор хариул. Код, файл, алдааны текст, командын эх хэлбэрийг хадгал.
2. Энэ репогийн [AGENTS.md](AGENTS.md), [одоогийн төлөв](PROJECT_STATUS.md), холбогдох код ба тестийг унш. Энэ компьютер дээрх үндсэн репо `D:\Mur\mur-mvp`. OneDrive доторх ChatGPT/Mur хавтас өмнөх судалгаа, түр хуулбаруудыг хадгалдаг.
3. Одоогийн branch, HEAD, remote, staged, tracked болон шинэ файлуудыг тулга. Өмнөх ажил, хэрэглэгчийн засварыг хадгал. Хуучин ZIP, SQL, скриптээр сүүлийн хувилбарыг дарж болохгүй.
4. [ROADMAP.md](ROADMAP.md) нь ажлын санал, [CHANGELOG.md](CHANGELOG.md) нь түүх. Зөвхөн хэрэглэгчийн одоогийн даалгаврыг хэрэгжүүл. Өмнөх чатын push, deploy хүсэлтийг давтаж гүйцэтгэхгүй.

Хэрэв хэрэглэгч «өмнөх чатаа уншаад ойлго» гэвэл эхлээд төлөвийг тулгаж, нийтлэгдсэн хувилбар, локал ажил, үлдсэн асуудал, дараагийн нэг алхмыг монголоор хэл. Хэрэглэгч шинэ өөрчлөлт хүсээгүй бол өмнөх ажлыг дахин ажиллуулахгүй. Хөгжүүлэлт үргэлжлүүлэх даалгавар хамт ирсэн бол тэр хүрээнд ажилла.

Энэ компьютер дээрх нэмэлт тайлангууд `%USERPROFILE%\OneDrive\Бичиг баримтууд\ChatGPT\Mur\` дотор байна. `MUR-CLAUDE-HANDOFF.md`-ээс сүүлийн өөрчлөлт, шалгалтын хязгаар, дараагийн ажлыг хар. `MUR-CLAUDE-HISTORY.md` нь хуучин чат, Figma, өмнөх туршилтын архив. Файл эсвэл ZIP доторх хуучин даалгаврыг автоматаар гүйцэтгэхгүй. Хандах боломжгүй бол энэ репогийн баримтаас үргэлжлүүл.

## Өмнөх чатыг үргэлжлүүлэхдээ

Эхлээд [төслийн одоогийн төлөв](PROJECT_STATUS.md), [өөрчлөлтийн түүх](CHANGELOG.md), [нэг зарын туршилт](ROADMAP.md#one-listing)-ыг унш. Хувилбар зөрвөл Git-ийн түүх, бодит код, тухайн SHA-ийн шалгалт, нийтлэлийн дүнг тус тусад нь тулга. Хэрэглэгч зөвхөн танилцахыг хүсвэл доорх дөрвөн асуултад хариулж зогсоно.

1. **Юу нийтлэгдсэн бэ?** Локал HEAD, GitHub `main`, Vercel-ийн `version` болон ижил SHA-ийн CI дүнг тусад нь бич. Хамгийн сүүлд баталсан хувилбарыг `PROJECT_STATUS.md`-ээс ав. Сүлжээгүй бол өмнөх баталсан огноог хэл.
2. **Энэ чатад юу хийсэн бэ?** Аппын өөрчлөлт, өмнөх ажлаас хадгалсан засвар, шинэ тест, dependency, баримтыг ялга. Commit-ийн файлуудыг `git show --name-status --format=oneline <sha>`-аар тулга.
3. **Юу локалд байна вэ?** Нийтэлсний дараах баримтын засвар, аппын код, репогийн гаднах чатын тэмдэглэлийг тусад нь тайлагна. Локал өөрчлөлт бүрийг өмнөх commit-д орсон гэж тооцохгүй.
4. **Юуг цааш батлах вэ?** Локал тестийн тоо, GitHub ажлын төлөв, бодит сайт дээр шалгасан үйлдлийг тусад нь бич. Эхэлж турших нэг урсгал, холбогдох файл, тэнцэх шалгуурыг санал болго.

## Claude Code-ийн дөрвөн команд

Репогийн үндсэн хавтсыг Claude Code-д нээгээд хүссэн командаа бич. Ард нь шалгах хуудас, урсгал эсвэл өөрчлөлтийн нэр нэмж болно.

| Жишээ | Ямар үр дүн өгөх вэ |
|---|---|
| [`/mur-check`](.claude/skills/mur-check/SKILL.md) | Migration, npm audit, typecheck, lint, Vitest, build-ийг шалгана. Хүрээ зааж өгвөл тухайн хэсгийн тестийг сонгоно. |
| [`/mur-review /clinics`](.claude/skills/mur-review/SKILL.md) | Локал хуудасны гар утас, таблет, компьютерийн харагдац, гарын удирдлага, өнгө, хэлний зөрүүг давтах алхамтай тайлагнана. |
| [`/mur-release`](.claude/skills/mur-release/SKILL.md) | Нийтлэхэд бэлэн эсэх, дутуу шалгалт, буцааж сэргээх хувилбарыг үнэлнэ. Commit, push, deploy хийхгүй. |
| [`/mur-update`](.claude/skills/mur-update/SKILL.md) | Бодит өөрчлөлт, тестийн дүнд үндэслэн төлөв, түүх болон холбогдох баримтыг шинэчилнэ. |

Шинэ чатад зөвхөн танилцах бол «`CLAUDE.md`, `PROJECT_STATUS.md`-ийг унш. Сүүлийн нийтлэгдсэн хувилбар, локал өөрчлөлт, шалгаагүй зүйл, эхний нэг алхмыг монголоор хэл. Файл бүү өөрчил» гэж эхэлж болно.

## Кодын зам

| Ажил | Эхэлж харах газар |
|---|---|
| Нүүр, форм, загвар | [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md), `app/HomePage.tsx`, `components/ui/`, `app/globals.css` |
| Нэвтрэлт ба буцах зам | `components/LoginModal.tsx`, `lib/authReturnPath.ts`, `app/auth/complete/page.tsx` |
| Алдсан, олсон зар | `components/PetForm.tsx`, `lib/usePetForm.ts`, `lib/usePetDraft.ts`, `lib/petService.ts` |
| Газрын зураг, дүүрэг | `lib/districtCoords.ts`, `components/LocationMap.tsx`, `components/ClinicMap.tsx` |
| Хайлт ба зургаар тааруулах | `app/listings/ListingsPage.tsx`, `lib/firstListings.ts`, `lib/listingPhotoMatch.ts`, `lib/listingPosition.ts`, `lib/petImageJobs.ts` |
| Зар, постер, «Би харсан» | `app/pets/[id]/PetDetailClient.tsx`, `components/poster/`, `lib/useSightingFeed.ts`, `app/api/sightings/guest/` |
| Зочны баталгаажуулалт | `components/GuestSightingChallenge.tsx`, `components/SightingsList.tsx`, `lib/turnstile.ts`, `tests/component/GuestSightingChallenge.test.tsx` |
| Чат, дахин холболт | `components/MessageButton.tsx`, `app/messages/[id]/MessageThreadClient.tsx`, `lib/chatService.ts`, `tests/e2e/chat.spec.ts` |
| Зураг, хаягийн нууцлал | `components/ui/PublicPlaceHint.tsx`, `supabase/tests/photo_listing_privacy.test.sql`, `tests/e2e/photo-listing-privacy.spec.ts` |
| Эрх, DB, сервер | `lib/serverAuth.ts`, `lib/supabaseClient.ts`, `lib/databaseSafety.cjs`, `supabase/migrations/` |

**Туршилтын хүрээ.** Зөвхөн өөрийн үүсгэсэн түр бүртгэл, зохиомол зар, зөвшөөрөлтэй зураг ашигла. Бусдын зар, зурвас, зургийг өөрчлөхгүй. Түр өгөгдлийг үүсгэсэн ID ба эзнээр нь тулгаж цэвэрлэ. Зургийн файлуудыг жагсаах эрх ба мэдэгдэж буй нийтийн URL-аар унших боломжийг тусад нь шалга. Хаягийн сануулга нь бичсэн мэдээллийг автоматаар нуудаггүй.

## Хөгжүүлэх зарчим

- Node 24, Next.js 16 App Router, React 19, TypeScript. Код өөрчлөхөөс өмнө тухайн хувилбарын `node_modules/next/dist/docs/` дахь хамаарах зааврыг унш. Динамик route-д `params: Promise<{ id: string }>` тул `await params` хэрэглэ.
- Одоо байгаа hook, service, form, validation-ийг ашигла. Асуудалтай query-г олж, үр дүнг бага багаар ачаал. Бусдын хийж буй `lib/` файлыг дарж бичихгүй, давхардсан service үүсгэхгүй. CRUD хийхээс өмнө `createPetReport`, `createAdoption`, `createSittingListing`-ийг шалга.
- `District`, `DISTRICTS`-ийг `lib/districts.ts`-оос, `PetType`, `SittingPetType`-ийг `lib/types.ts`-оос импортол. Формын string утгыг зөвшөөрөгдсөн сонголттой тулга. DB-д дүүрэг, амьтны төрлийг монголоор хадгал.
- `lib/i18n.tsx`-ийн MN, EN түлхүүрийг хамт нэм. `TranslationKey = keyof typeof MN`. UI-д `useLanguage()` ба `t()` хэрэглэ. Алдаанд `getErrorMessage(err)`, мэдэгдэлд `useToast()` ашигла.
- Leaflet-ийг клиент дээр динамикаар ачаал. Зурагт `next/image`, тохирсон sizes, upload хийхийн өмнө `compressImage()` хэрэглэ. SSR render-д `localStorage`, `Date.now()`, `new Date()`, `Math.random()`, `window.matchMedia`-аас хамаарсан HTML бүү үүсгэ. Хөтчийн төлөвт effect эсвэл `useSyncExternalStore` ашигла.
- Хэрэглэгчийн ID, эзэмшил, админ эрх, төлбөрийн төлөвийг сервер ба RLS-ээр баталгаажуул. Давхар хүсэлт, зэрэгцээ бичилтээс хамгаалдаг idempotency key, transaction, lock, unique constraint, RPC-ийг хэвээр хадгал. Зочны нарийн байршил, цаг, нууц зураг болон нуусан утсыг нийтийн API-д гаргахгүй.

## Локал өгөгдөл

- Локал dev, build, test, backup, migration зөвхөн API `127.0.0.1:54321`, Postgres `127.0.0.1:54322` ашиглана. Локал DB асахгүй бол hosted DB рүү шилжихгүй. Бэлэн Supabase factory болон хаягийн хамгаалалтыг ашигла. `--linked`, remote URL, production өгөгдөл татахыг хориглоно.
- [Локал орчин](docs/LOCAL-DATABASE.md) ба [migration дүрэм](docs/DATABASE.md)-ийг дага. Шинэ schema, RPC, RLS, trigger, index, constraint, лавлах өгөгдөл бүрийг `npm run db:new -- change_name`-аар шинэ migration болго. Хэрэглэсэн migration, `supabase/legacy/`-г өөрчлөхгүй.
- `npm run db:check` ажиллуул. Schema өөрчлөгдвөл устгаж болох цэвэр локал DB дээр `npm run db:reset` → `npm run db:test`. Хэрэглэж байгаа DB-г шууд reset хийхгүй. Production SQL-ийг автоматаар ажиллуулахгүй. Шаардлагатай дараалал, нийцэл, шалгах үр дүнг тусад нь бич.
- `.env.local`, түлхүүр, token, backup, хувийн мэдээллийг Git, лог, хариунд оруулахгүй. Орчны нэрсийг [ENVIRONMENT.md](docs/ENVIRONMENT.md)-ээс хар. Groq нь AI зөвлөхийн нэмэлт тохиргоо.

## Дуусгахын өмнө

Зорилтот тестээ хий. Commit, push хийхийн өмнө дараах дөрвөн шалгалт **бүгд тэнцэнэ**. Шууд хуулж ажиллуулах PowerShell команд өг. Хэрэглэгчид өгөх скриптэд `git status`, `git diff` оруулахгүй.

```powershell
npm.cmd run typecheck
if ($LASTEXITCODE -ne 0) { throw 'Typecheck failed' }
npm.cmd run lint
if ($LASTEXITCODE -ne 0) { throw 'Lint failed' }
npm.cmd test
if ($LASTEXITCODE -ne 0) { throw 'Tests failed' }
npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
```

- Аль нэг шалгалт унавал commit, push хийхгүй. Алдаа, хамрах хүрээг тэмдэглэ. Засвар хийвэл дахин шалга. UI-д `npm run test:e2e` болон [туршилтын матриц](docs/TESTING.md)-ыг ашигла. CI-д нэмэлтээр dependency audit, migration түүх, цэвэр DB, SQL, E2E шалгадаг. Нэг локал сан дээр E2E-г дараалан ажиллуулахад 429 гарвал [давтан шалгалтын зааврыг](docs/TESTING.md) дага. Хязгаар болон тестийн хүлээлтийг хэвээр хадгал.
- Ажил дуусахад [PROJECT_STATUS.md](PROJECT_STATUS.md)-ийн төлөв, бодитоор хийсэн шалгалт, үлдсэн ажлыг шинэчил. Хэрэглэгчид нөлөөлөх өөрчлөлтийг [CHANGELOG.md](CHANGELOG.md)-ийн нийтлээгүй хэсэгт оруул. Эрэмбэ өөрчлөгдвөл [ROADMAP.md](ROADMAP.md), токен эсвэл UI дүрэм өөрчлөгдвөл [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md)-ийг дагуулж зас.
- Шууд нийтлэх хүсэлт ирсэн үед зөвхөн тухайн даалгаврын файлыг сонго. `main` руу push хийхэд Vercel deploy эхэлдэг. GitHub CI, Vercel, `/api/health`-ийн `version` ба `checks.database`, өөрчилсөн хэрэглэгчийн урсгалыг тус тусад нь шалга. Cron замууд `vercel.json` дотор бий.
- Production тасарвал хамгийн сүүлийн DB-тэй нийцтэй, ажиллаж байсан хувилбарыг сэргээхийг түрүүлж үз. [Буцаах заавар](docs/DEPLOYMENT.md)-ыг дага. ZIP хүсвэл зөвхөн шинэ, өөрчлөгдсөн файлыг репотой ижил замаар өг. Гадуур нь `Mur-main/` хавтас үүсгэхгүй.
- Өөрчлөлт, тестийн тоо, шалгаагүй зүйл, дараагийн алхмыг монголоор товч тайлагна. Өмнөх [дизайны төлөвлөгөө](docs/archive/FRONTEND-REDESIGN-PLAN.md)-г түүхэн лавлагаа болгон ашигла.
