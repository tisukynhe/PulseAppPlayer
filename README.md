# Pulse — música e pesquisa integrada

O Pulse mantém a interface web AMOLED, favoritos locais e player incorporado do YouTube. A pesquisa agora passa por uma API própria em Python/FastAPI, em vez de chamar instâncias públicas do Invidious diretamente do navegador.

## Estrutura

- `index.html`, `style.css`, `script.js`: interface e player.
- `config.js`: endereço público da API (editar depois de publicar no Render).
- `main.py`: API FastAPI que pesquisa no catálogo do YouTube Music.
- `requirements.txt`: dependências Python.
- `render.yaml`: configuração inicial para o Render.

## Publicar a API no Render

1. Envie esta pasta para um repositório GitHub.
2. No Render, escolha **New + → Blueprint** e conecte o repositório, ou crie um **Web Service** usando a pasta `Pulse` como raiz.
3. O Render usará `render.yaml`. Se criar o serviço manualmente, configure:
   - Runtime: Python
   - Build command: `pip install -r requirements.txt`
   - Start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`
4. Quando o deploy terminar, abra `https://SEU-SERVICO.onrender.com/health`. A resposta esperada é `{"status":"ok","service":"pulse-api"}`.
5. Edite `config.js` e troque `https://SEU-SERVICO.onrender.com` pelo endereço real do serviço, sem `/` no final.
6. Publique novamente os arquivos do front-end onde você hospedar o site. Se alterar `config.js`, recarregue o site sem cache.

## Teste local (opcional)

Com Python 3.10 ou mais recente:

```bash
python -m venv .venv
# Windows: .venv\\Scripts\\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

Depois, abra `http://127.0.0.1:8000/health` e configure `config.js` para `http://127.0.0.1:8000`.

## Observações

- `ytmusicapi` é uma biblioteca comunitária não oficial que conversa com a interface do YouTube Music; não é uma API oficial do Google. O funcionamento pode mudar se o YouTube alterar seus serviços.
- A API só pesquisa metadados e IDs de vídeos. A reprodução continua pelo YouTube IFrame Player API; vídeos com incorporação bloqueada podem não tocar.
- O plano gratuito do Render pode suspender serviços inativos e a primeira chamada pode demorar.
- CORS está aberto (`*`) para facilitar o protótipo. Antes de um lançamento público, substitua a variável `CORS_ORIGINS` pelos domínios exatos do Pulse.
- Não é necessário copiar código do OpenTune. Assim evitamos incorporar código GPL ao Pulse; usamos a biblioteca `ytmusicapi`, publicada sob licença MIT.
