# SUA projekt – RADIOlogNIKI

Mikrostoritve za radijske postaje. Trenutni Docker Compose zažene **users, ads, weather, notifications in payments** ter njihove ločene podatkovne baze. `traffic` in `obituaries` imata za zdaj v tem repozitoriju le osnutka OpenAPI; frontend in API gateway še nista vključena v Compose.

| Storitev | API in dokumentacija | Baza na gostitelju |
| --- | --- | --- |
| Skupni pregled specifikacij | <http://localhost:8081> | – |
| Users (FastAPI) | <http://localhost:9001/docs> | MongoDB `localhost:7001` |
| Ads (FastAPI) | <http://localhost:9002/docs> | MongoDB `localhost:7002` |
| Weather (NestJS) | <http://localhost:9003/docs> | PostgreSQL `localhost:7003` |
| Notifications (NestJS) | <http://localhost:9004/docs> | PostgreSQL `localhost:7004` |
| Payments (Express/TypeScript) | <http://localhost:9005/docs/>; [OpenAPI](http://localhost:9005/openapi.yaml) | MongoDB `localhost:7005` |

## Zagon celotnega projekta

Potrebujete Docker z `docker compose`, proste zgornje porte in za payments še račun Stripe v **testnem načinu** ter nameščen [Stripe CLI](https://docs.stripe.com/cli/install). Vse ukaze Docker izvajajte v **korenski mapi projekta**, kjer je `docker-compose.yml`.

### 1. Pripravite korenski `.env`

Če ga še nimate, kopirajte predlogo:

```sh
cp .env.example .env
```

V Windows PowerShellu uporabite `Copy-Item .env.example .env`. Če `.env` že obstaja, ga **ne prepišite**: dodajte le manjkajoče nastavitve iz `.env.example`, obstoječi `JWT_SECRET_KEY` pa ohranite. Vsako ime nastavitve naj bo v `.env` **samo enkrat**; zadnja podvojena vrednost lahko preglasi pravo.

Za payments preverite te vrednosti v **korenskem** `.env`:

```dotenv
USERS_API_URL=http://users-api:8000
ADS_API_URL=http://ads-api:8000
PAYMENTS_API_URL=http://payments-api:8000
PAYMENTS_DATABASE_URL=mongodb://payments-db:27017/payments_db
PAYMENTS_API_PORT=9005
PAYMENTS_DATABASE_PORT=7005
PAYMENTS_INTERNAL_KEY=sem_vnesite_svoj_nakljucni_kljuc
STRIPE_SECRET_KEY=sk_test_iz_vasega_Stripe_racuna
STRIPE_WEBHOOK_SECRET=whsec_iz_vasega_Stripe_CLI
CHECKOUT_SUCCESS_URL=http://localhost:9005/payments/success
CHECKOUT_CANCEL_URL=http://localhost:9005/payments/cancel
```

`PAYMENTS_INTERNAL_KEY` mora biti ločen od `JWT_SECRET_KEY`. Na macOS/Linux ga ustvarite z `openssl rand -hex 32`. Na Windows PowerShellu lahko uporabite:

```powershell
$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
[Convert]::ToBase64String($bytes)
```

Testni `STRIPE_SECRET_KEY` (začetek `sk_test_`) dobite med [API ključi v Stripe Dashboardu](https://dashboard.stripe.com/apikeys). `STRIPE_WEBHOOK_SECRET` (začetek `whsec_`) dobite v naslednjem koraku **iz Stripe CLI**; to ni isti ključ kot Stripe API key ali JWT. Poskrbite, da sta CLI in API ključ povezana z istim testnim računom/peskovnikom. Nobenega od teh ključev ne objavite, ne pošiljajte v posnetkih zaslona in ne dodajte `.env` v Git.

**Naslovi znotraj Dockerja:** API vsebniki dosežejo druge vsebnike prek imen `users-api`, `ads-api`, `payments-api`, `payments-db` in internega porta `8000` oziroma `27017`. `localhost:9001` in `localhost:7005` sta naslova **na vašem računalniku**; znotraj payments vsebnika ne delujeta za povezavo z users oziroma MongoDB. Na gostitelju naj se Stripe CLI povezuje na `localhost:9005`.

### 2. Zaženite Stripe CLI

V ločenem terminalu po potrebi izvedite `stripe login`, nato:

```sh
stripe listen --all-snapshot --forward-to http://localhost:9005/payments/webhook
```

CLI izpiše `Ready` in podpisni ključ `whsec_...`. Ta ključ vnesite v **korenski** `.env` kot `STRIPE_WEBHOOK_SECRET`. Terminal z `stripe listen` pustite odprt med testiranjem. Trenutni Stripe CLI pri `--forward-to` zahteva tudi `--all-snapshot` ali `--events`; samo `--forward-to` lahko vrne napako. Podpisni ključ CLI ni enak ključu morebitnega webhook endpointa v Dashboardu. Glejte [Stripe CLI listen](https://docs.stripe.com/cli/listen).

### 3. Zaženite Docker Compose

```sh
docker network inspect sua-services-network >/dev/null 2>&1 || docker network create sua-services-network
docker compose config --quiet
docker compose up --build -d
docker compose ps
curl http://localhost:9005/health
```

V PowerShellu lahko namesto prve vrstice enkrat izvedete `docker network create sua-services-network`; sporočilo, da omrežje že obstaja, je pričakovano. `curl` naj vrne `{"status":"ok"}`. To preveri proces, ne pa uspeha prihodnjega plačila. Če urejate `.env` po zagonu, znova ustvarite vsebnike, ki uporabljajo spremenjene nastavitve, na primer `docker compose up -d --force-recreate payments-api ads-api`. Pri spremembah kode uporabite `docker compose up --build -d`.

## Preizkus plačila oglasa od začetka do konca

Ne potrebujete frontenda ali prave kartice. Za trenutno testno ceno `cost_short` je prikazanih **20,00 EUR** (cenovne kategorije trenutno določa ads; končni cenik je stvar dogovora skupine).

1. Odprite [Users Swagger](http://localhost:9001/docs). Pri `POST /users/register` registrirajte uporabnika z vlogo `user` ali uporabite obstoječega. Pri `POST /users/login` dobite `access_token`. Žeton velja 30 minut; če poteče, se znova prijavite. Vloge `station` payments ne sprejme za plačevanje.
2. Odprite [Ads Swagger](http://localhost:9002/docs). Kliknite **Authorize**, prilepite samo vrednost `access_token` (brez besede `Bearer`) in potrdite. Swaggerji imajo ločene prijave.
3. Pri `POST /ads/create` ustvarite osnutek, na primer z `title`, `tags: ["tag_events"]` in `cost_class_id: "cost_short"`. Pričakujete **201**, `id` oglasa in `status: "draft"`. Izbirne vrednosti oznak dobite z `GET /ads/tags`, cenovne kategorije pa z `GET /ads/cost_classes`.
4. Pri `POST /ads/submit/{ad_id}` uporabite ID osnutka. Pričakujete **200**, `ad.status: "pending"`, `paymentId` in `checkoutUrl`. Ads pokliče payments, payments prek users preveri JWT in pri ads preveri lastnika ter ceno. Ponovljen zahtevek za isti osnutek uporabi obstoječe plačilo oziroma sejo.
5. `checkoutUrl` odprite v brskalniku. Preverite oznako **Peskovnik** in znesek. Izberite kartico in uporabite [Stripeovo testno kartico](https://docs.stripe.com/testing) `4242 4242 4242 4242`, poljuben prihodnji datum in poljuben trimestni CVC. Ne uporabite prave kartice. Po zaključku se odpre lokalna stran `payments/success`; **preusmeritev sama ne potrdi plačila**.
6. Preverite okno s Stripe CLI: dogodki morajo priti na `/payments/webhook` z uspešnim odgovorom. V [Payments Swaggerju](http://localhost:9005/docs/) se ločeno pooblastite z istim žetonom, pri `GET /payments/{id}` vnesite `paymentId` in preverite **200**, `status: "paid"`.
7. V Ads Swaggerju z `GET /ads/{ad_id}` preverite **200**, `status: "published"`. Obvestilo ads se ob začasni nedosegljivosti ponavlja; če ni takoj objavljen, počakajte nekaj sekund in preverite znova.

**Pomembno:** `POST /payments` je zaščiten interni klic iz ads oziroma obituaries; za običajen preizkus ga ne kličite neposredno iz Swaggerja. Stripe v testnem načinu ne premakne pravega denarja.

## Povezava med mikrostoritvami

Payments ima lastno MongoDB (`payments_db`) in hrani ID uporabnika, `source` (`ad` ali `obituary`), ID osnutka, znesek v **centih**, valuto `eur`, stanje in ID Stripe seje. Podatkov o karticah ne hrani. Podprta stanja so `draft`, `creating`, `pending`, `paid`, `failed` in `canceled`. `paid` nastane po preverjenem Stripe webhooku; samo vrnitev brskalnika na success URL ni dovolj. Ponovljeni webhook dogodki in obvestila izvorni storitvi se obravnavajo idempotentno.

**JWT:** users izda podpisan žeton z identiteto (`sub`), vlogo, časom izdaje in potekom. Payments ne preverja JWT s svojo kopijo skrivnega ključa, temveč kliče `POST /users/authenticate`. Prijavljeni uporabnik mora imeti vlogo `user`; ID plačnika se vzame iz preverjenega žetona. Interni klici med storitvami uporabljajo še glavo `X-Service-Key` z vrednostjo `PAYMENTS_INTERNAL_KEY`. Stripe webhook preveri podpis `Stripe-Signature` nad surovim telesom zahtevka in ne uporablja uporabniškega JWT.

**Ads:** `POST /ads/submit/{ad_id}` kliče `POST /payments` z uporabnikovim Bearer žetonom, `X-Service-Key`, `source: "ad"` in `sourceId`. Payments nato kliče ads `GET /ads/internal/{id}/payment/quote`. Ads vrne `sourceId`, `ownerId`, `status`, `amountCents` in `currency`; payments preveri lastništvo in znesek. Po potrjenem plačilu payments pokliče `POST /ads/internal/{id}/payment/confirm`. Ads pred objavo preveri zapis prek `GET /internal/payments/{paymentId}` in znesek ter objavi samo ustrezni `pending` oglas.

**Obituaries (za kolegico):** implementacija te storitve v trenutnem Compose še ne obstaja. Da bodo plačila osmrtnic delovala, naj obituaries hrani osnutek z lastnikom in ceno ter implementira isti pogodbeni vmesnik:

| Metoda in pot na obituaries | Namen |
| --- | --- |
| `GET /obituaries/internal/{id}/payment/quote` | Za osnutek vrne `sourceId`, `ownerId`, `status` (`draft` ali `pending`), pozitivni celoštevilski `amountCents` in `currency: "eur"`. Zahteva `X-Service-Key`. |
| `POST /obituaries/internal/{id}/payment/confirm` | Prejme `paymentId`, `sourceId`, `amountCents`, `currency`. Zahteva `X-Service-Key`, prek payments preveri `paid`, lastnika, vrsto storitve, ID in znesek ter idempotentno objavi samo ustrezni osnutek. |

Obituaries naj začne plačilo s `POST /payments` (`source: "obituary"`, `sourceId`), uporabnikovim Bearer žetonom in `X-Service-Key`, nato z uporabnikovim žetonom pokliče `POST /payments/{id}/checkout` ter uporabniku vrne `checkoutUrl`. Za delovanje je treba obituaries dodati tudi v Compose ali jo zagnati na istem Docker omrežju in nastaviti `OBITUARIES_API_URL` na njen **notranji** naslov, na primer `http://obituaries-api:8000`. Dokler teh endpointov in vsebnika ni, plačila osmrtnic ni mogoče preizkusiti.

Payments izpostavi še `GET /payments`, `GET /payments/{id}`, dva `PUT` za obračunske podatke in naslov potrdila v stanju `draft`, `DELETE /payments/{id}` za preklic osnutka in `DELETE /payments/{id}/checkout` za preklic odprte seje. Celoten aktualni seznam poti in teles zahtevkov je na [Payments OpenAPI](http://localhost:9005/openapi.yaml). Potrjenega plačila ni mogoče izbrisati prek teh endpointov.

## Težave pri zagonu

| Simptom | Preverite |
| --- | --- |
| `curl localhost:9005/health` prekine povezavo; `MongoServerSelectionError` za `localhost:7005` | V korenskem `.env` nastavite `PAYMENTS_DATABASE_URL=mongodb://payments-db:27017/payments_db` in znova ustvarite payments vsebnik. |
| Payments vrne `503 Users service unavailable`; ads vrne splošni `502` | V payments vsebniku preverite `docker compose exec payments-api printenv USERS_API_URL ADS_API_URL`; pravilni vrednosti sta `http://users-api:8000` in `http://ads-api:8000`. V `.env` odstranite podvojene vrstice, popravite naslova in znova ustvarite payments vsebnik. |
| `GET /payments` vrne `401` | Prijavite se znova in posodobite token v Payments Swaggerju; JWT velja 30 minut. |
| `pending` ne preide v `paid` | Preverite, da `stripe listen` teče, da je `STRIPE_WEBHOOK_SECRET` v korenskem `.env` enak ključu trenutnega CLI listenerja in da so webhook dogodki dostavljeni z odgovorom 200. Po spremembi `.env` znova ustvarite payments vsebnik. |
| `paid`, oglas pa še `pending` | Počakajte nekaj sekund; preverite `docker compose logs --tail=100 payments-api ads-api` ter interni URL `ADS_API_URL`. |
| `GET /payments` vrne `[]` | Pomeni, da za trenutno prijavljenega uporabnika še ni plačil; ustvarite osnutek in uporabite `POST /ads/submit/{ad_id}`. |

Za stanje uporabite `docker compose ps`, za dnevnike `docker compose logs --tail=100 payments-api ads-api users-api`. Pri deljenju izpisov prekrijte žetone in ključe. Dokumentacija na `/payments/docs` lahko vrne 301 preusmeritev na `/payments/docs/`, kar je normalno.

## Ustavitev

```sh
docker compose down
```

To odstrani vsebnike, **ohrani** podatke v imenovanih volumnih. `docker compose down --volumes` izbriše podatke vseh baz; uporabite ga le, če jih res želite zavreči. Stripe CLI ustavite s Ctrl+C. Za nadaljnji zagon običajno zadošča `docker compose up -d`; po spremembi kode uporabite `docker compose up --build -d`.
