# CaetanoFinancas -- Contexto do Projeto

Documento de referencia arquitetural.
Para historico detalhado de cada sessao e commit, leia HISTORY.md.

---

## O que e

Aplicacao web para controle financeiro pessoal do Leandro Caetano da Silva,
substituindo uma planilha Google Sheets. O app replica a logica da planilha
com fidelidade -- mesmos calculos, mesmos valores, mesma Prova Real do Nubank.

---

## Stack

Frontend  : Vite + React 19 + TypeScript + Tailwind CSS v4.0.9
Backend   : .NET 10 (Web API com Controllers classicos)
Banco     : SQLite + EF Core 10 (WAL mode)
Graficos  : Recharts 3 + Framer Motion 14
Deploy FE : Vercel (controle-financeiro-sigma-drab.vercel.app)
Deploy BE : Fly.io -- PENDENTE (regiao gru, gratis)

---

## Estrutura de Pastas (apos 04/12/2026)

controle-financeiro/
  docs/
    CONTEXT.md              <- Este arquivo
    HISTORY.md              <- Historico completo de sessoes e commits
  frontend/                 <- (renomeado de app/)
    src/
      App.tsx               <- 8 abas, header, Ctrl+K
      api/client.ts         <- HTTP client, BASE = VITE_API_URL/api
      types/api.ts          <- Tipos TypeScript
      vite-env.d.ts         <- import.meta.env types
      index.css             <- Tema light, CSS vars
      components/tabs/
        TabResumo.tsx       <- KPIs, barra ciclo Nubank/saldo, donut, Prova Real
        TabReceitas.tsx     <- Donut + barras receitas, + Receita, editar/remover
        TabContas.tsx       <- Contas do mes com check de pago (espelha a planilha)
        CheckToggle.tsx     <- Checkbox redondo (pago/recebido)
        TabValoresReceber.tsx <- Por pessoa, check de recebido por item / pessoa
        TabNubank.tsx       <- KPIs fatura, assinaturas colapaveis, EntryList
        TabPiques.tsx       <- Dinheiro/Pix com donut + EntryList
        TabAmazon.tsx       <- KPIs, parcelas c/ barra progresso, EntryList
        TabXus.tsx          <- Resumo Leticia: proprio/Julio/Claudia/Biel
        EntryList.tsx       <- Filtro por tag + edicao inline (compartilhado)
        chartUtils.ts       <- tooltipStyle, fmtBrl
      components/
        AddEntryModal.tsx   <- 3 modos: Guiado (padrao), Rapido, Lote
        ModoGuiado.tsx      <- Chips de tag coloridos + sub-pessoa Xus
        ModoLote.tsx        <- Importacao em lote
        CsvImportModal.tsx  <- Import CSV com spinner
      lib/
        fmt.ts              <- brl(), CHART_COLORS, CATEGORY_COLORS, TAG_PREFIXES
        parser.ts           <- Parser de comandos rapidos e faturas
    .env.example            <- VITE_API_URL=https://api.fly.dev (SEM /api!)
    vite.config.ts          <- Proxy /api -> localhost:5148 (dev apenas)

  backend/                  <- (renomeado de src/)
    CaetanoFinancas.slnx
    CaetanoFinancas.Api/
      Controllers/
        CyclesController.cs         <- GET/PUT/POST/PATCH/DELETE cycles+entries+obligations
        ImportController.cs         <- POST /api/import/csv
        MonthCyclesController.cs    <- /api/month-cycles (legado)
        ThirdPartyPersonsController.cs
      Dtos/ CycleDtos.cs, ImportDtos.cs
      Entities/ MonthCycle, ExpenseEntry, FixedObligation, IncomeItem, ThirdPartyPerson, Enums
      Infrastructure/ AppDbContext.cs, DbSeeder.cs (Seed Jul-Dez 2026),
                      SchemaUpgrader.cs (ALTER TABLE das colunas novas no startup)
      Services/ FinancialCalculationService.cs, CycleRolloverService.cs (botao Proximo mes)
      Program.cs
  Dockerfile, fly.toml, scripts/backup-sqlite.ps1

---

## Modelo de Dados

MonthCycle
  Id                      : "YYYY-MM" (ex: "2026-12")
  CONVENCAO               : Dezembro/2026 = gastos de Novembro, pagos em Dezembro
  UltraInvoiceTotal       : fatura bruta Nubank (editavel inline na UI)
  EmergencyReserveTarget  : meta de reserva (R$300)
  UltraInvoicePaid / AmazonInvoicePaid / ReserveSaved : checks da aba Contas

FixedObligation
  SubtractFromUltraInvoice: true  -> FullInvoiceAmount entra em TotalAssinaturas
  IncludeInMyAccounts     : false -> nao entra no Saldo Livre
  CriticalAlert           : exibe alerta vermelho no topo
  Paid                    : assinatura no cartao -> ja cobrada na fatura
                            demais contas      -> ja paga (aba Contas)
  IsContract              : contador de contrato (Aluguel 09/12): avanca, mas nao some apos 12/12
  FullInvoiceAmount       : valor cheio na fatura (antes de dividir)
  SplitPeople             : quantas pessoas dividem (Spotify=6, Netflix=2, Disney+=4)

ExpenseEntry
  Source           : NubankUltra | AmazonCard | Piques | Boleto
  SubtractFromUltra: true -> entra em TotalTerceiros
  InformationalOnly: true -> so rastreamento, fora de TODOS os calculos
  SubTag           : J (Julio via Xus) | U (Julia) | C (Claudia/Sogra)
  OwnerId != null  : e valor a receber (aba Valores a Receber)
  IsRecurring      : copiado todo mes (Netflix Xus, CFT Jaum, WellHub Sogra...)
  Received         : valor a receber ja recebido

IncomeItem
  Recurrence       : Mensal (copiada no proximo mes) | Pontual (ferias, 13o, PPR...)
  DefaultAmount    : valor normal usado no proximo mes (ex: CLT de Dez com desconto de ferias)

ThirdPartyPerson (IDs): xus, jaum, sogra, julio, julia, tia, geovane, elvis

---

## Logica de Calculo

PROVA REAL: Diferenca = FaturaTotal - TotalAssinaturas - TotalTerceiros - TotalMeusGastos
  TotalAssinaturas : FixedObligation com SubtractFromUltraInvoice=true E Paid=true (cobradas)
                     usa FullInvoiceAmount. Assim fecha com a fatura PARCIAL no meio do ciclo.
  TotalTerceiros   : NubankUltra + SubtractFromUltra=true + !InformationalOnly
  TotalMeusGastos  : NubankUltra + SubtractFromUltra=false + !InformationalOnly
  Exata: 0 | Arredondamento: <=0.02 (verde) | Divergente: >0.02 (vermelho)

SALDO LIVRE: Receitas - TotalObrigacoesFixas - TotalGastosPorFonte - Reserva
  TotalGastosPorFonte: SubtractFromUltra=false + InformationalOnly=false (qualquer fonte)
  Dezembro/2026: Saldo = -R$743,43 | Janeiro/2027: Saldo = R$2.956,96

INCREMENTO AUTOMATICO FATURA:
  AddEntries(NubankUltra pessoal)   -> UltraInvoiceTotal += amount
  DeleteEntry(NubankUltra pessoal)  -> UltraInvoiceTotal -= amount
  RegisterObligation (cobrada)      -> UltraInvoiceTotal += FullInvoiceAmount (desde 06/12/2026)
  UnregisterObligation (desfazer)   -> UltraInvoiceTotal -= FullInvoiceAmount
  Proximo mes                       -> fatura nasce com os lancamentos copiados que caem no Ultra

PROXIMO MES (CycleRolloverService):
  Receitas  : so Mensais, no DefaultAmount ?? Amount. Pontuais nao vem.
  Contas    : parcelas avancam (titulo junto: 04/10 -> 05/10); quitadas somem;
              IsContract continua apos a ultima com CriticalAlert (renovar).
  Lancamentos: parcelados com parcelas restantes + IsRecurring. Avulsos nao vem.
  Nada vem pago/cobrado/recebido.

---

## Endpoints

GET    /api/cycles
GET    /api/cycles/{id}
PUT    /api/cycles/{id}
POST   /api/cycles/{id}/entries
PATCH  /api/cycles/{id}/entries/{n}
DELETE /api/cycles/{id}/entries/{n}
PATCH  /api/cycles/{id}                      (flags: faturas pagas, reserva, fatura)
POST   /api/cycles/{id}/incomes
PATCH  /api/cycles/{id}/incomes/{n}
DELETE /api/cycles/{id}/incomes/{n}
POST   /api/cycles/{id}/obligations
PATCH  /api/cycles/{id}/obligations/{n}
DELETE /api/cycles/{id}/obligations/{n}
POST   /api/cycles/{id}/obligations/{n}/register
POST   /api/cycles/{id}/obligations/{n}/unregister
DELETE /api/month-cycles/{id}                 (legado: unico jeito de apagar um mes)
POST   /api/cycles/{id}/next
POST   /api/import/csv

Documentacao (somente em Development):
  /swagger          -> Swagger UI
  /scalar           -> Scalar
  /openapi/v1.json  -> documento OpenAPI
  Descricoes vem dos /// <summary> dos controllers (GenerateDocumentationFile=true)

---

## Componente EntryList (compartilhado por Nubank, Piques, Amazon)

- Filtro por tag: clicar no grafico/lista -> filtra lancamentos
  Categorias nao selecionadas: 40% opacidade
  Cabecalho muda animado: "Alimentacao - 5 lancamentos - R$1.234"
- Edicao inline: hover -> lapis -> painel violet-50 animado
  (descricao, valor, data, tag dropdown)
- Delete: lixeira no hover
- AnimatePresence mode=popLayout

---

## Convencoes

SubTag   : [J]=Julio via Xus, [U]=Julia, [C]=Claudia/Sogra
Prefixo  : [CAR]=carro, [MCD]=mercado, [FAR]=farmacia
Cores    : Nubank=violet, Amazon=blue, Piques=amber, Boleto=slate
Tema     : light (fundo #F1F5F9, cards brancos, border slate-100)

---

## Deploy

Frontend: Online -- controle-financeiro-sigma-drab.vercel.app
Backend : PENDENTE

Comandos:
  fly auth login
  fly apps create caetano-financas-api
  fly volumes create data --region gru --size 1
  fly deploy --ha=false

Vercel apos deploy:
  VITE_API_URL = https://caetano-financas-api.fly.dev  (SEM /api)

---

## Itens Concluidos

  [x] .NET 10 + SQLite + Domain Core
  [x] Frontend React 19 com design system
  [x] Quick-Add Parser + Lote
  [x] Fly.io Dockerfile + fly.toml
  [x] Migracao Minimal APIs -> Controllers classicos
  [x] Dashboard redesenhado: 7 abas, Recharts + Framer Motion
  [x] Incremento/decremento automatico fatura
  [x] RegisterObligation (InformationalOnly=true)
  [x] PATCH obligations
  [x] TabXus (sub-pessoa)
  [x] Assinaturas colapaveis + alerta atrasadas
  [x] Saldo negativo com sinal de menos
  [x] Barras de progresso nas parcelas Amazon
  [x] EntryList: filtro por tag + edicao inline
  [x] ModoGuiado: chips de tag + sub-pessoa Xus
  [x] Renomeacao app/->frontend/, src/->backend/
  [x] docs/CONTEXT.md + docs/HISTORY.md
  [x] Swagger UI (/swagger)
  [x] Proximo mes refeito + aba Contas + recebidos + Receitas editaveis

## Proximos Passos

  [ ] DEPLOY: fly deploy --ha=false + VITE_API_URL no Vercel
  [ ] Preencher UltraInvoiceTotal Jul/Ago/Set/Out/Nov 2026 (atualmente 0)
  [ ] Importar historico de outros meses via CSV
  [ ] Backup automatico: backup-sqlite.ps1

## Repositorio

  GitHub: https://github.com/Leandr0Caetan0/controle-financeiro
  Branch: main
  Vercel: auto-deploy no push
