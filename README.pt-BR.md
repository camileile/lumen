<div align="center">

<img src="lumen-web/public/mascot.png" width="120" alt="Mascote do Lumen, uma criaturinha verde em pixel art" />

# Lumen

**Pense duas vezes antes de confiar num link.**

Uma extensão de navegador e um painel que mostram sinais sobre as fontes que você lê na internet,<br />para você navegar com mais contexto e menos piloto automático.

[**Testar no ar**](https://lumen-ecru.vercel.app) · [**Baixar a extensão**](https://lumen-ecru.vercel.app/lumen-extension.zip) · [Como funciona](#como-funciona) · [Rodar localmente](docs/DEVELOPMENT.md)

[English](README.md) · Português

</div>

<br />

<img src="docs/readme/landing.jpg" width="100%" alt="Página inicial do Lumen: 'Mais contexto. Menos piloto automático.' com o mascote verde e os rótulos A/B/C/D" />

## Como interpretar uma categoria

A classificação guarda duas informações. A letra agrupa a fonte e o campo `knownSource` diz se houve correspondência na lista.

| Endereço de exemplo | Categoria | Fonte reconhecida |
| --- | --- | --- |
| www.bbc.com | A | sim |
| ibge.gov.br | B | sim |
| example.org | B | não |

A última linha mostra por que uma letra isolada pode enganar. Veja a [normalização e a busca por domínio](lumen-backend/src/domain/source-classifier.ts) e [como o histórico é agregado](lumen-backend/src/domain/analytics.ts).

## Por que eu fiz

Desinformação costuma chegar como um link no grupo ou um post no feed, e quase ninguém para pra olhar a fonte. As ferramentas que existem costumam responder "verdadeiro" ou "falso" sem explicar o porquê, o que leva à desconfiança ou à confiança cega.

O Lumen segue outro caminho: ele **não dá veredito**. Mostra um score, um rótulo A/B/C/D e uma explicação curta sobre a *fonte*, ali onde você está lendo, e deixa a decisão com você.

## O que ele faz

<table>
  <tr>
    <td width="68%" valign="top">
      <img src="docs/readme/dashboard.jpg" width="100%" alt="Painel do Lumen com a estimativa atual, a linha de tendência, a distribuição A/B/C/D e as fontes observadas recentemente" />
    </td>
    <td width="32%" valign="top">
      <img src="docs/readme/extension.jpg" width="100%" alt="Popup da extensão do Lumen mostrando score 92, rótulo A, o domínio e os controles de privacidade" />
    </td>
  </tr>
  <tr>
    <td valign="top"><b>Painel</b>: sua estimativa recente, tendência, média semanal e distribuição A/B/C/D, feitas só com observações que existem de verdade.</td>
    <td valign="top"><b>Extensão</b>: o sinal da página em que você está, sem trocar de aba.</td>
  </tr>
</table>

- **Sinais, não vereditos.** Cada fonte recebe um score de 0 a 100 e um rótulo: A (referência), B (neutra ou desconhecida), C (atenção editorial) ou D (maior risco). A interface sempre avisa que é uma estimativa automatizada, não uma checagem de fatos.
- **Privado por padrão.** A observação automática começa **desligada**. Quando ligada, só a origem da fonte é enviada (`https://site.com/`, nunca a URL completa), e você pode apagar seu histórico ou desconectar um navegador quando quiser.
- **IA opcional.** A classificação vem de listas locais de fontes. Se estiver configurado, o Lumen também pode consultar um modelo pelo OpenRouter, e volta para as regras locais quando ele não responde.

## Como funciona

```mermaid
flowchart LR
    A["Extensão do Chrome<br/>(Manifest V3)"] -- "só a origem da fonte" --> B["API<br/>Express + Prisma"]
    C["App web<br/>Next.js"] --> B
    B --> D[("SQLite")]
    B -. opcional .-> E["OpenRouter<br/>(IA)"]
```

| Parte | Stack | O que faz |
| --- | --- | --- |
| `lumen-extension` | JavaScript, Chrome Manifest V3 | Aplica as regras locais de domínio na hora e sincroniza com a sua conta quando conectada |
| `lumen-backend` | Node.js, Express, TypeScript, Prisma, SQLite, Zod | Contas, análises, histórico e sessões de dispositivo, com autenticação JWT e limite de requisições |
| `lumen-web` | Next.js, React, TypeScript | Página inicial, cadastro e login, e o painel |

Os três apps são independentes de propósito: cada um instala, roda e quebra sozinho.

## Decisões de que eu me orgulho

- **Dados honestos.** Os gráficos só mostram dias que têm observações. Nada é inventado ou interpolado para o painel parecer mais cheio.
- **Tokens curtos para a extensão.** A extensão usa tokens de acesso de 15 minutos e tokens de dispositivo de 30 dias que se renovam, e cada navegador conectado pode ser revogado separadamente pelo painel.
- **URL minimizada.** Caminho, parâmetros e âncoras são removidos antes de qualquer coisa sair do navegador. O Lumen nunca guarda o que você estava lendo, só de onde veio.
- **Feito em fases.** O projeto está sendo modernizado aos poucos (segurança, dados, privacidade, UX), cada fase na sua branch e no seu pull request, com CI rodando lint, checagem de tipos, testes e auditoria de dependências.

## Limitações

- A análise se baseia principalmente no domínio e em listas fixas de fontes. O Lumen não lê a matéria inteira e não verifica se uma afirmação é verdadeira.
- O SQLite serve bem para um protótipo. O banco de produção depende do uso real.
- A extensão ainda não está na Chrome Web Store. Por enquanto, é instalada pelo ZIP.

## Rodar localmente

Você precisa do Node.js 22 e do npm 10. Copie `lumen-backend/.env.example` para `.env` e `lumen-web/.env.example` para `.env.local` e, em dois terminais:

```bash
cd lumen-backend
npm ci && npm run prisma:migrate:deploy && npm run dev   # API em http://localhost:3000
```

```bash
cd lumen-web
npm ci && npm run dev                                    # web em http://localhost:3001
```

Depois carregue a pasta `lumen-extension` como extensão sem pacote em `chrome://extensions`. Variáveis de ambiente, testes e empacotamento estão no **[guia de desenvolvimento](docs/DEVELOPMENT.md)** (em inglês).

<br />

<div align="center">
  <sub>Feito por <a href="https://github.com/camileile">Camile Lima</a> em Garanhuns, PE.</sub>
</div>
