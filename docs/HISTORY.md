# CaetanoFinancas - Historico de Desenvolvimento

Este arquivo documenta TUDO que foi alterado na aplicacao, sessao por sessao.
Leia junto com CONTEXT.md para ter o contexto total do projeto.

---

## Estrutura de Pastas Atual

04/12/2026: app/ -> frontend/ e src/ -> backend/
~08/12/2026: frontend/ -> front/ e backend/ -> back/ (feito pelo usuario)
Estrutura completa e atualizada: ver CONTEXT.md.

front/src/components/tabs/ contem (lista historica de 04/12; ver CONTEXT.md):
- TabResumo.tsx        : KPIs, barras ciclo Nubank + saldo, donut por fonte, Prova Real
- TabReceitas.tsx      : Donut + barras receitas
- TabValoresReceber.tsx: Listas por pessoa (Xus, Jaum, Tia, Geovane, Elvis)
- TabNubank.tsx        : KPIs fatura/gastos/terceiros, assinaturas colapaveis, EntryList
- TabPiques.tsx        : Donut + barras + EntryList com filtro por tag
- TabAmazon.tsx        : KPIs, parcelas com barra progresso, EntryList
- TabXus.tsx           : Resumo da Leticia por sub-pessoa (Julio, Claudia, Biel)
- EntryList.tsx        : Componente compartilhado: filtro por tag + edicao inline
- chartUtils.ts        : tooltipStyle e fmtBrl compartilhados

---

## SESSAO 1 - 19-20/11/2026: Fundacao

Commits: Initial commit, Estrutura Solution .NET 10, Frontend Vite+React,
         Lancamento Facilitado, Meu Prompt, Ajustes, db create, db partners

### Backend (.NET 10 + SQLite)
- Entidades: MonthCycle, IncomeItem, FixedObligation, ExpenseEntry, ThirdPartyPerson
- FinancialCalculationService com 3 metodos:
  - CalculateUltraReconciliation (Prova Real)
  - CalculateMonthSummary (Saldo Livre)
  - CalculateThirdPartySummaries
- DbSeeder com dados reais Jul-Dez 2026
- Minimal APIs (depois migrado para Controllers)
- 6 testes unitarios passando
- ThirdPartyPersons: xus, jaum, sogra, julio, julia, tia, geovane, elvis
- SubTag: J (Julio via Xus), U (Julia), C (Claudia/Sogra)

### Frontend
- Vite + React 19 + TypeScript + Tailwind CSS v4.0.9
- Design system: Nubank=violet, Amazon=blue, Piques=amber, Boleto=slate
- Parser de comandos rapidos (parser.ts)
- Modal de lancamento 3 modos: Rapido, Guiado, Lote
- Atalho Ctrl+K abre modal

---

## SESSAO 2 - 21-22/11/2026: Infra, Deploy e Grande Refatoracao

Commits: Fix Vercel Error, fly.io setup, context to change machine,
         Minimal API to Classic API, CSV Import Fix, Ajustes no Docker,
         DTOs e Client Fix, Context Update, Nova identidade visual,
         Ajuste no alerta da prova real, CSV Loading...,
         Regra de negocio + Novo Valor fatura

### Fix Vercel Error (49e82dc)
- Variavel VITE_API_URL adicionada ao client.ts
- BASE = ${VITE_API_URL}/api em producao (sem /api na env var!)
- Fix de CORS no backend

### fly.io setup (13404cb)
- Dockerfile multi-stage (.NET 10, porta 8080)
- fly.toml (regiao gru, volume /app/data, 256mb, ha=false para SQLite)
- .dockerignore excluindo bin/, obj/, *.db, frontend/
- appsettings.json aponta para /app/data/caetanofinancas.db

### Minimal API to Classic API (56168ad)
- MIGRACAO COMPLETA: Minimal APIs -> Controllers classicos
- Pasta Endpoints/ removida
- Criados: CyclesController, ImportController, MonthCyclesController, ThirdPartyPersonsController
- DTOs em pasta Dtos/: CycleDtos.cs, ImportDtos.cs
- Program.cs: AddControllers() + MapControllers()
- JSON: AddControllers().AddJsonOptions() (ConfigureHttpJsonOptions so vale para Minimal APIs)
- SuppressImplicitRequiredAttributeForNonNullableReferenceTypes = true
- types/api.ts e vite-env.d.ts recriados no frontend

### Nova identidade visual (0587637)
- DASHBOARD COMPLETAMENTE REDESENHADO
- Tema light/clean (fundo #F1F5F9, cards brancos com sombra)
- Fontes: Plus Jakarta Sans (interface) + Outfit (numeros monetarios)
- 7 abas animadas com Framer Motion:
  Resumo > Receitas > Valores a Receber > Nubank > Xus > Dinheiro/Piques > Amazon
- Recharts 3 + framer-motion 14 instalados
- Cada aba com identidade visual propria:
  - TabResumo: KPIs, gauge ciclo Nubank (dia 02-02), barra saldo com cor dinamica,
                donut por fonte, Prova Real card
  - TabReceitas: Donut por tipo, barras por fonte, lista detalhada
  - TabValoresReceber: Donut+barras por pessoa, listas individuais (Xus, Jaum, Tia...)
  - TabNubank: KPIs fatura/gastos/terceiros/assinaturas, donut+barras por tag,
                lista com delete+editar, filtro por categoria clicavel
  - TabPiques: Donut+barras por categoria, lista com filtro+edicao
  - TabAmazon: KPIs, barras de progresso nas parcelas, lista com filtro+edicao
  - TabXus: Resumo Leticia (proprio/Julio/Claudia/Biel), donut, categorias
- types/api.ts criado (tipos espelhando JSON da API)
- vite-env.d.ts criado

### Ajuste no alerta da prova real (67f71ea)
- Arredondamento (+-0.02) exibe verde OK, nao laranja
- Divergente exibe vermelho com ring e pulsacao
- Mensagem de orientacao no estado divergente

### CSV Loading... (c71c746)
- Modal CSV migrado para tema light
- Spinner animado durante importacao
- CsvImportModal usa BASE exportado do client.ts

### Regra de negocio + Novo Valor fatura (498cf1a)
- CyclesController.AddEntries: ao adicionar lancamento NubankUltra pessoal,
  incrementa UltraInvoiceTotal automaticamente
- CyclesController.DeleteEntry: ao deletar lancamento NubankUltra pessoal,
  reverte o valor da fatura (simetria)
- Correcao na Prova Real: RegisterObligation cria entry como InformationalOnly=true
  (evita dupla contagem em TotalMeusGastos)

---

## SESSAO 3 - 22-25/11/2026: Features Avancadas

Commits: Altera ordem gastos nu + db update + dbSeeder update,
         Xus Update, Nubank + Amazon + Lancamentos + Resumo Update,
         db, Ordenacao Nubank, Registrar Assinatura, Alguns ajustes,
         db fix, Listagem com Agrupamento de categorias

### Altera ordem gastos nu (ba0b568)
- Lancamentos do Nubank ordenados: data DESC, id DESC (mais recente no topo)
- DbSeeder atualizado: novos lancamentos 20/11 e 21/11 do Nubank
- Seed: Futsal Toyota Heber corrigido para Entretenimento (era Carro)
- Fatura dezembro atualizada para R$6.202,70
- Spotify ativado na Prova Real (SubtractFromUltraInvoice=true)
- Jaum: Spotify + CFT marcados como SubtractFromUltra=true (aparecem em Valores a Receber)
- Vacina Lara: confirmado que e minha metade + metade da Xus (cada um paga 403.75)

### Xus Update (99bfaf2)
- TabXus criado: resumo completo da Leticia
- Separacao por sub-pessoa: dela propria, Julio ([J] Disney+), Claudia, Biel
- Disney+ com prefixo [J] = Julio paga via Xus (InformationalOnly=true)
- Netflix da Xus incluido no total dela
- Totais: APENAS XUS vs TOTAL (incluindo Julio via Xus)

### Nubank + Amazon + Lancamentos + Resumo Update (5671aa7)
- TabNubank: secao de assinaturas colapaveis (mostrar/esconder)
- TabNubank: alerta para assinaturas atrasadas (vencidas e nao pagas)
- TabNubank: botao Registrar Cobranca por assinatura com animacao
- Animacao fluida na abertura/fechamento da lista de assinaturas (AnimatePresence)
- TabResumo: valor negativo quando saldo estourar mostra sinal de menos
- TabAmazon: barras de progresso animadas nas parcelas (Oculos, Embreagem)
- TabPiques e TabAmazon: filtro por categoria clicavel no grafico

### Registrar Assinatura (4533423)
- Endpoint POST /api/cycles/{id}/obligations/{oblId}/register
  - Cria ExpenseEntry InformationalOnly=true (nao duplica em TotalMeusGastos)
  - Marca FixedObligation como Paid=true (previne registro duplo)
  - NAO incrementa UltraInvoiceTotal (FullInvoiceAmount ja esta em TotalAssinaturas)
- Endpoint PATCH /api/cycles/{id}/obligations/{oblId}
  - Permite alterar subtractFromUltraInvoice, paid, includeInMyAccounts, criticalAlert
- api/client.ts: metodo registerObligation adicionado

### Ordenacao Nubank (e4788c6)
- Lista de lancamentos do Nubank: data DESC, id DESC como desempate
- Mesmo dia: lancamento mais recente (maior id) aparece primeiro

### Listagem com Agrupamento de categorias (7e067c7)
- EntryList.tsx criado: componente compartilhado com:
  - Filtro por tag: clicar no grafico ou lista de categorias filtra os lancamentos
  - Edicao inline: botao lapis abre form de edicao animado (descricao, valor, data, tag)
  - Delete com icone lixeira SVG
  - AnimatePresence mode=popLayout para animacoes de entrada/saida
  - Tag dropdown com todas as categorias predefinidas
- TabNubank, TabPiques, TabAmazon: todos usam EntryList agora
- ModoGuiado atualizado:
  - Campo Tag: chips coloridos clicaveis (nao mais texto digitavel)
  - Botao + outra para tag customizada
  - Pessoas sem [J][U][C] ao lado
  - Xus com dropdown sub-pessoa (Dela propria / Julio / Claudia / Biel)
  - Guiado como modo padrao (antes era Rapido)

---

## SESSAO 4 - 04/12/2026: Reorganizacao

Commits: Renomeando front, Renomeando back, Renomeando front 2, .gitignore update

### Renomeacao de pastas
- app/ renomeado para frontend/
- src/ renomeado para backend/
- .gitignore atualizado para novas paths
- docs/CONTEXT.md e docs/HISTORY.md criados nesta sessao

---

## SESSAO 5 - 05-06/12/2026: Swagger, Proximo Mes, Contas e Recebidos

### Swagger
- Swashbuckle.AspNetCore.SwaggerUI em /swagger (Development), sobre o /openapi/v1.json
- GenerateDocumentationFile: os /// <summary> dos controllers viram descricao no Swagger

### Botao Proximo Mes refeito (CycleRolloverService + 7 testes)
Problemas do /next antigo (Janeiro/2027 tinha nascido errado):
- CLT de Dez era Pontual (desconto de ferias) -> Janeiro nasceu so com R$900 de receita
- Titulo das parcelas nao avancava ("Embreagem 04/10" com parcela 5)
- Recorrentes de terceiros (Netflix Xus, CFT Jaum...) nao eram copiados
Agora: DefaultAmount na receita, contador no titulo avanca, IsRecurring nos lancamentos,
IsContract para o aluguel (09/12 avanca e nao some), fatura nasce com os parcelados do Ultra.

### Prova Real: so assinaturas cobradas (decisao do usuario)
- TotalAssinaturas passou a contar so Paid=true
- Register agora SOMA na fatura; novo Unregister desfaz (remove lancamento + subtrai)
- Meses com fatura preenchida (Set, Out, Dez) tiveram as assinaturas marcadas como cobradas
  para manter o mesmo resultado de antes; Jul/Ago/Nov (fatura 0) ficaram como estavam

### Novas abas / interacoes
- Aba Contas: check de pago por conta, por fatura (Nubank/Amazon) e reserva; + Conta; valor editavel
- Valores a Receber: tudo que tem dono e a receber; check por item e "Recebi tudo" por pessoa
- Receitas: + Receita (ex: 2a parcela do 13o), editar valor, remover

### Colunas novas sem migrations
- SchemaUpgrader faz ALTER TABLE ADD COLUMN idempotente no startup (banco usa EnsureCreated)

### Dados
- Dez/2026: Aluguel 08/12 contrato, CLT Mensal c/ DefaultAmount 6.336,05, Elisangela 02/03,
  Emprestimo Itau com dono Tia, recorrentes marcados, "WellHub Sogra" sem "(repasse Dez)"
- Jan/2027 recriado: CLT 6.336,05 + CFT 900; Claude Code R$113,85 (dia 04); Seg. Obra R$0;
  Prime/NuCel/Claude cobradas; 8 lancamentos Nubank (03-05/12); fatura R$1.231,75 (Exata)

### Ajustes em Valores a Receber
- Layout em colunas (masonry): sem buracos entre os cards de pessoas
- Geovane linha a linha (Super Muffato 12/11, Carne Moida, Padaria Paloma, Super Muffato 19/11)
  no lugar de "Repasse Geovane (nascimento filho)" -- esse motivo nunca foi informado pelo usuario
- Sub-tag [J]/[C]/[U] so na Xus (ela recebe de terceiros). Removida de Jaum, Tia/Gui, Elvis,
  Geovane e Sogra; PATCH de lancamento ganhou clearSubTag
- Icones por pessoa mantidos (usuario gosta da identidade de cada um, inclusive a guitarra do Elvis)

---

## SESSAO 6 - 06-10/12/2026: Usabilidade

### Git
- caetanofinancas.db/-shm/-wal removidos do indice (git rm --cached): o .gitignore ja tinha
  *.db, mas arquivos ja versionados nao sao ignorados. Arquivos continuam no disco.
- Regra do usuario: NUNCA commitar nem oferecer commit; ele mesmo commita.

### Valores a Receber
- Cabecalho da pessoa abre/recolhe a lista (mesma animacao das assinaturas). Pendentes comecam
  abertos, quitados recolhidos. Recolhido mostra quanto falta receber.
- Quitados vao para a secao "Ja recebido" no fim da pagina (com total recebido).

### Lancamentos
- Campo "Data da compra" no modo Guiado (Hoje/Ontem/Anteontem); modo Rapido entende
  ontem/anteontem/hoje, "em 05/12", "dia 05/12" e "05/12/2026".
- Bug corrigido: data era gravada com toISOString() (UTC) -> apos 21h saia o dia seguinte.
- Tag Mercado no Guiado e na edicao (cor do prefixo [MCD]).

### Graficos e ordenacao
- Top Categorias (Nubank, Amazon, Piques, Xus): todos os rotulos (interval=0) e altura
  proporcional ao numero de barras; tooltip "Valor" em vez de "value".
- Assinaturas da aba Nubank ordenadas por dia de cobranca.
- Aba Contas ordenada por dia de pagamento, com as faturas Nubank (09) e Amazon (10) na ordem.
- Faturas Nubank e Amazon colapsaveis na aba Contas; "Fatura Cartao Amazon" -> "Fatura Amazon".
- Lapis de edicao de valor nos boletos (Copel, Internet, Sanepar, Seg. Obra).
- Aluguel: titulo sem o contador ("Aluguel — Venc. dia 10", renomeado via API em Dez e Jan e no seed);
  selo cinza agora "Contrato: 08/12".

### Renomeacao front/ e back/: referencias corrigidas
- Dockerfile: src/CaetanoFinancas.Api -> back/CaetanoFinancas.Api (deploy quebraria)
- .dockerignore: app/ -> front/ (senao o frontend + node_modules iria para a imagem)
- scripts/backup-sqlite.ps1 e scripts/*.py: caminho do banco src/ -> back/
- Nao alterados: scripts/create-docs.py (gerador antigo dos docs, historico) e .graphify/ (indice gerado)

### Investigacao: diferenca de R$89 na Prova Real de Jan/2027
- Usuario corrigiu a fatura para R$1.641,36 e sobrou +R$89. Era a mensalidade do Nubank Ultra,
  que nao estava lancada. Ela so e cobrada em alguns meses (depende do gasto): lancamento comum,
  nao assinatura.
- Achados no caminho (ainda nao corrigidos, aguardando decisao do usuario):
  1. PATCH de lancamento (mudar valor) nao ajusta UltraInvoiceTotal
  2. Compra de terceiro no Nubank (SubtractFromUltra=true) nao soma na fatura no AddEntries
  Ambos fazem a fatura automatica ficar diferente da real.

---

## SESSAO 7 - 15/12/2026

- Netflix: R$59,90 -> R$71,90 a partir de 12/12 (ciclo Jan/2027); metade de cada um R$35,95
  (assinatura e "Netflix Xus"). Dez/2026 e anteriores mantidos. Alterado via API.
- Compra dividida ao meio: POST /entries/split, ExpenseSplitService, colunas SplitGroupId,
  SplitTotal e SplitWithId (SchemaUpgrader). Opcao no modo Guiado, aviso "pagando metade" na
  lista e "metade de R$X" em Valores a Receber. Nessas compras, editar e remover ja ajustam a
  fatura (os 2 achados da Sessao 6 seguem abertos para lancamentos comuns).
- PERSON_CFG (nomes, cores e icones das pessoas) movido para front/src/lib/people.ts.
- Parcelado no Guiado: valor total + numero de parcelas (antes "2/6" + valor da parcela).
  Valores a Receber mostra "parcela 1/6".
- Compras parceladas minhas sairam das listas de gastos e foram para a aba Contas (dentro da fatura
  do cartao, ou linha com check em Piques/Boleto). Nova coluna ExpenseEntries.Paid.
- Corrigidos os 2 achados da Sessao 6: compra de terceiro no Ultra agora soma na fatura (antes a
  Prova Real descontava algo que nunca entrou: "Presente Amigo Daltonico" da Xus deu -76,43), e
  editar o valor de um lancamento do Ultra ajusta a fatura pela diferenca.
- Bug: Guiado gravava [J] em toda compra da Leticia (mesmo "Dela propria") e [C] em Sogra/Tia;
  Lote gravava [J] em Jaum e [U] em Sogra. Agora sub-tag so vem do "Pagando por quem?" da Xus.
  Lancamento 166 corrigido (sem [J]) e fatura de Jan +76,43 via API.
- 21/12: modos Rapido e Lote removidos (ModoLote.tsx e lib/parser.ts apagados). O antigo Guiado
  virou EntryForm.tsx, a unica forma de lancar; a janela nao tem mais abas.
- 21/12: importacao CSV removida (botao "CSV", CsvImportModal.tsx, ImportController.cs com
  POST /api/import/csv e ImportDtos.cs). Historico de meses antigos nao sera importado por CSV.
- Bug corrigido: "1.200,50" era lido como 1,20 no Guiado e na edicao (agora parseMoney).

---

## Decisoes Tecnicas Importantes

### [SUBSTITUIDA em 06/12/2026] Por que NAO incrementar UltraInvoiceTotal no RegisterObligation?
(Hoje a Prova Real so conta assinaturas cobradas e o Register soma na fatura. Ver Sessao 5.)
A Prova Real funciona assim:
  Diferenca = FaturaTotal - TotalAssinaturas - TotalTerceiros - TotalMeusGastos
TotalAssinaturas ja usa FullInvoiceAmount da FixedObligation (subtractFromUltraInvoice=true).
Se incrementassemos UltraInvoiceTotal quando registramos, o valor subiria mas as assinaturas
ja estavam sendo descontadas, criando dupla contagem e divergencia.

### Por que a fatura sobe automaticamente ao adicionar lancamentos pessoais no Nubank?
Para evitar divergencia na Prova Real a cada lancamento novo. O usuario nao precisa
atualizar a fatura manualmente para cada gasto, apenas para correcoes pontuais.
(Endpoints: AddEntries incrementa, DeleteEntry decrementa)

### Por que InformationalOnly=true no RegisterObligation?
O FullInvoiceAmount da assinatura ja entra em TotalAssinaturas via FixedObligation.
Se o ExpenseEntry criado pelo registro tambem entrasse em TotalMeusGastos, seria
dupla contagem. InformationalOnly=true exclui o entry dos calculos mas mantem o registro.

### Convencao de ciclo mensal
Dezembro/2026 = gastos feitos em Novembro, pagos em Dezembro.
O cartao Nubank vira dia 02 (ciclo dia 02 ao dia 02 do mes seguinte).

### Jaum nos Valores a Receber
O CFT do Jaum (R$900) e pago via Pix direto, nao passa pela fatura do Nubank.
Por isso os lancamentos dele tem SubtractFromUltra=true (entram em TotalTerceiros
para rastreamento).

### Spotify na Prova Real
Ativado em novembro/2026 quando a cobranca foi confirmada (dia 20).
FullInvoiceAmount=40.90, dividido por 6 pessoas = R$6,82 minha parte.

### Protecao contra banco corrompido (WAL mode)
Nunca usar Stop-Process enquanto SQLite esta em WAL mode. Para modificar o banco,
usar sempre a API REST com a API rodando, ou com a API parada E os arquivos
.db-wal/.db-shm ja checkpointados.

---

## Estado do Deploy

Frontend: Online em controle-financeiro-sigma-drab.vercel.app
Backend:  Pendente (fly deploy nao feito ainda)

Comandos para deploy do backend:
  git add . && git commit -m mensagem && git push
  fly auth login
  fly apps create caetano-financas-api
  fly volumes create data --region gru --size 1
  fly deploy --ha=false
  fly status

Apos o deploy, configurar no Vercel:
  VITE_API_URL = https://caetano-financas-api.fly.dev   (SEM /api no final)

---

## Scripts de Manutencao (nao commitados)

Os arquivos em scripts/*.py sao utilitarios de manutencao pontual, NAO commitados:
- fix-assinaturas.py          : Ativa Disney+ e marca outras assinaturas como pagas
- fix-ultra-total.py          : Corrige UltraInvoiceTotal no banco via SQLite direto
- add-novos-lancamentos.py    : Adicionava lancamentos do CSV (NAO usar - causou duplicatas)
- remove-lancamentos-errados.py: Removia lancamentos duplicados via SQLite
- fix-disney.py               : Ativava subtractFromUltraInvoice no Disney+
- check-tables.py             : Verificava tabelas do banco SQLite
