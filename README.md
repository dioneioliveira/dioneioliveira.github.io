# DYOLIVEIRAYT

Site do canal [DYOLIVEIRAYT](https://www.youtube.com/@dyoliveirayt): velocross, camping e aventuras ao ar livre.

No ar em **https://dioneioliveira.github.io**

Todo o conteúdo do site (vídeos, fotos, campings, próxima corrida) fica em `js/config.js`.
Qualquer mudança enviada para a branch `main` vai ao ar em 1 a 2 minutos.

O bloco **Desafio 2027** (logo depois da roleta, com contagem regressiva) também fica em `js/config.js`, em `desafio2027`:
troque textos e `status` de cada desafio e, quando o vídeo sair, coloque o código dele em `video` para aparecer o botão "Ver no vídeo".

## Atualização automática todo dia

Todo dia, por volta das **7h** (horário de Brasília), o GitHub roda `scripts/atualizar.py`
(o horário é aproximado: o GitHub pode atrasar a execução). Ele:

- busca os vídeos mais recentes do canal (sem os Shorts);
- atualiza o número de inscritos e o total de vídeos;
- sincroniza a **Loja** com a vitrine de afiliado da Shopee (collshp.com/dyoliveirayt): produto novo entra, produto removido ou esgotado sai, preço é atualizado;
- grava tudo em `js/auto.js` e publica o site.

Não precisa de chave de API. Vídeo novo que não está no `config.js` entra com o título do YouTube
e uma categoria escolhida pelo título; para ajustar título ou categoria, cadastre o vídeo no `config.js`.

Para rodar na hora: aba **Actions** → **Atualização automática do site** → **Run workflow**.

## Loja da família

A loja mostra os produtos da vitrine da Shopee automaticamente. No `js/config.js`, em `loja`:

- `ajustes`: nome curto, categoria e descrição de cada produto da vitrine (pelo código do produto). Use `ocultar: true` para esconder um item.
- `produtos`: produtos adicionados à mão, por exemplo do Mercado Livre (`mercadolivre: "link"`).
