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

## Estrutura de Pastas (apos 09/12/2026)

controle-financeiro/
  docs/
    CONTEXT.md              <- Este arquivo
    HISTORY.md              <- Historico completo de sessoes e commits
  front/                    <- (app/ -> frontend/ -> front/)
    src/
      App.tsx               <- 8 abas, header, Ctrl+K
      api/client.ts         <- HTTP client, BASE = VITE_API_URL/api
      types/api.ts          <- Tipos TypeScript
      vite-env.d.ts         <- import.meta.env types
      index.css             <- Tema light, CSS vars
      components/tabs/
        TabResumo.tsx       <- KPIs, barra ciclo Nubank/saldo, donut, Prova Real
        TabReceitas.tsx     <- Donut + barras receitas, + Receita, editar/remover
        TabContas.tsx       <- Contas do mes com check de pago, ordenadas por dia de pagamento
                               (faturas Nubank dia 09 / Amazon dia 10 entram na ordem)
        CheckToggle.tsx     <- Checkbox redondo (pago/recebido)
        TabValoresReceber.tsx <- Por pessoa (cards colapsaveis), check de recebido,
                                 quitados na secao "Ja recebido" no fim da pagina
        TabNubank.tsx       <- KPIs fatura, assinaturas colapaveis (por dia de cobranca), EntryList
        TabPiques.tsx       <- Dinheiro/Pix com donut + EntryList
        TabAmazon.tsx       <- KPIs, parcelas c/ barra progresso, EntryList
        TabXus.tsx          <- Resumo Leticia: proprio/Julio/Claudia/Biel
        EntryList.tsx       <- Filtro por tag + edicao inline (compartilhado)
        chartUtils.ts       <- tooltipStyle, fmtBrl
      components/
        AddEntryModal.tsx   <- 3 modos: Guiado (padrao), Rapido, Lote
        ModoGuiado.tsx      <- Chips de tag coloridos + sub-pessoa Xus + Data da compra
        ModoLote.tsx        <- Importacao em lote
        CsvImportModal.tsx  <- Import CSV com spinner
      lib/
        fmt.ts              <- brl(), parseMoney(), localISODate(), CHART_COLORS, CATEGORY_COLORS, TAG_PREFIXES
        parser.ts           <- Parser de comandos rapidos (com data) e faturas
    .env.example            <- VITE_API_URL=https://api.fly.dev (SEM /api!)
    vite.config.ts          <- Proxy /api -> localhost:5148 (dev apenas)

  back/                     <- (src/ -> backend/ -> back/)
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
    CaetanoFinancas.Tests/   <- xUnit: calculos + virada de mes (18 testes)
  Dockerfile, fly.toml      <- na raiz; Dockerfile publica back/CaetanoFinancas.Api
  .dockerignore             <- exclui front/, bin/obj, *.db, docs e scripts da imagem
  scripts/                  <- backup-sqlite.ps1 + scripts .py de manutencao (nao commitados)

Banco local: back/CaetanoFinancas.Api/caetanofinancas.db (+ -wal/-shm)
  NAO versionado (.gitignore *.db, *.db-shm, *.db-wal; removido do indice em 06/12/2026)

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
  IsContract              : contador de contrato do Aluguel (selo "Contrato: 09/12"; o titulo e so
                            "Aluguel — Venc. dia 10"): avanca, mas nao some apos 12/12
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
  Paid             : parcela minha em Piques/Boleto ja paga (aba Contas)
  SplitGroupId / SplitTotal / SplitWithId : compra dividida ao meio (ver Lancamentos)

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
POST   /api/cycles/{id}/entries/split    <- compra dividida ao meio (amount = valor cheio)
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

## Lancamentos

Data da compra (nem sempre e o dia do lancamento):
  Guiado : campo "Data da compra" + atalhos Hoje / Ontem / Anteontem (sem datas futuras)
  Rapido : "ontem", "anteontem", "hoje", "em 05/12" ou "dia 05/12", "05/12/2026"
           ("em"/"dia" evita confusao com parcela 2/6; data futura sem ano -> ano anterior)
  Lote   : data vem de cada linha colada
  Datas sempre locais (localISODate), nunca toISOString() -- UTC vira o dia seguinte apos 21h

Tags: Mercado (verde, igual ao prefixo [MCD]), Alimentacao, Farmacia, Higiene, Bebe, Transporte,
  Carro, Moto, Casa, Entretenimento, Beleza, Vestuario, Investimento, Parcela, Repasse, Estorno,
  Emprestimo, Saude, Compras, Streaming, Telefonia, Outros (+ tag livre)

Compra parcelada (Guiado): digita o valor TOTAL e o numero de parcelas (vazio = a vista).
  Grava Amount = total / parcelas (arredondado ao centavo) e InstallmentCurrent/Total. Comeca em 1;
  "Neste mes cai a parcela" serve para compra ja em andamento. Proximos meses: rollover avanca.
  Dividida + parcelada: cada parcela e dividida ao meio.
  Parcela de compra MINHA (ExpenseEntry.IsMyInstallment / isMyInstallment) e conta do mes: conta em
  TotalObrigacoesFixas, nao em GastosPorFonte, e nao aparece nas listas de gastos. Fica na aba Contas:
  Ultra/Amazon dentro da fatura; Piques/Boleto em linha propria com check de pago (campo Paid).
  Saldo Livre e Prova Real nao mudam. Parcelas de terceiros seguem em Valores a Receber.
  No modo Rapido, "2/6 34,90" continua sendo o valor DA PARCELA.

Compra dividida ao meio (Guiado, pessoa "Eu" > "Dividir ao meio com alguem"; ExpenseSplitService):
  Digita o valor CHEIO. Gera 2 lancamentos ligados por SplitGroupId:
    minha metade   : OwnerId null, SplitWithId = pessoa; aparece na lista com "pagando metade"
    metade da pessoa: OwnerId = pessoa, em Valores a Receber; nao pesa no Saldo Livre
                     (Ultra -> SubtractFromUltra; outras fontes -> InformationalOnly)
  Centavo impar fica comigo. No Ultra a fatura sobe pelo valor cheio.
  Editar (splitTotal = valor cheio) ou remover vale para as duas metades e ajusta a fatura.
  Parceladas: as duas metades sao copiadas no proximo mes.

Fatura Ultra automatica: TUDO que passa no Ultra soma em UltraInvoiceTotal -- meus gastos E os de
  terceiros (SubtractFromUltra, "Abater da Fatura Ultra"). So informativos ficam fora. Editar o
  valor ajusta pela diferenca; remover tira. A Prova Real desconta os de terceiros.
Sub-tag (Guiado): so na Xus, pelo "Pagando por quem?" (Dela propria = sem tag, Julio = [J],
  Claudia = [C], Biel = sem tag). Outras pessoas nunca tem sub-tag.

Mensalidade do Nubank Ultra: lancamento comum (nao e assinatura -- so cobra em alguns meses,
  depende do gasto). Ao lancar, a fatura sobe sozinha: se ja estava digitada com ela, corrigir.

---

## Aba Contas -- ordem

Reserva de Emergencia no topo; depois tudo por dia de pagamento:
  Punto (05) > Fatura Nubank (09) > Fatura Amazon (10) > Aluguel (10) > Copel (10) > Voxx (11)
  > Sanepar (14) > Seg. Obra (14) ... ; Gastos Dinheiro/Piques no fim (ja pagos no ato).
No mesmo dia, a fatura do cartao vem antes das contas avulsas; depois ordem alfabetica.
"Fatura Nubank Ultra" e "Fatura Amazon" abrem/recolhem pelo cabecalho (comecam recolhidas);
o check de fatura paga no cabecalho nao abre/recolhe.
Boletos (Copel, Internet, Sanepar, Seg. Obra) tem lapis ao lado do valor para editar
(o valor de qualquer conta tambem edita clicando nele).

---

## Convencoes

SubTag   : so na Xus ([J]=Julio via Xus, [U]=Julia, [C]=Claudia). Demais pessoas sem sub-tag.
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
  [x] Valores a Receber: cards colapsaveis, quitados no fim, Geovane linha a linha
  [x] Data da compra nos lancamentos (Guiado + Rapido)
  [x] Compra dividida ao meio com outra pessoa (Guiado)
  [x] Compra parcelada por valor total + numero de parcelas (Guiado)
  [x] Tag Mercado; graficos de categoria com todos os rotulos
  [x] Contas e assinaturas ordenadas por dia
  [x] Arquivos .db fora do git
  [x] Caminhos atualizados p/ front/ e back/ (Dockerfile, .dockerignore, scripts)

## Proximos Passos

  [ ] DEPLOY: fly deploy --ha=false + VITE_API_URL no Vercel
      (Vercel: conferir "Root Directory" = front no painel do projeto)
  [ ] Preencher UltraInvoiceTotal Jul/Ago/Set/Out/Nov 2026 (atualmente 0)
  [ ] Importar historico de outros meses via CSV
  [ ] Backup automatico: backup-sqlite.ps1
  [ ] (opcional) Editar lancamento ajustar a fatura pela diferenca; compra de terceiro no
      Nubank somar na fatura -- hoje os dois fazem a fatura automatica desviar da real

## Repositorio

  GitHub: https://github.com/Leandr0Caetan0/controle-financeiro
  Branch: main
  Vercel: auto-deploy no push
