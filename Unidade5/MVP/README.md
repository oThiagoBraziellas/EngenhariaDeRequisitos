# AGROAI · MVP

<p>
  <img src="https://img.shields.io/badge/React-19-1f5a3a?logo=react&logoColor=white" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-7-2f6b57?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Vite-8-5b6b63?logo=vite&logoColor=white" alt="Vite">
  <img src="https://img.shields.io/badge/Tailwind-4-5b6b63" alt="Tailwind 4">
  <img src="https://img.shields.io/badge/MapLibre_GL-6-5b6b63" alt="MapLibre GL">
  <img src="https://img.shields.io/badge/dados-Sentinel--2-e8b10d" alt="Sentinel-2">
</p>

Aplicativo web do AGROAI para o administrador da fazenda. Ele mostra a saúde de cada talhão pelas imagens de satélite, aponta onde há praga, doença, falta de água ou falha, diz o que fazer na semana e organiza a inspeção no campo. Funciona no computador, no tablet e no celular, e pode ser instalado como app.

O piloto usa a **Fazenda Boa Vista, em Cristalina (GO), safra 2025/26**: 1.678 ha, 14 talhões (5 pivôs e 9 de sequeiro), com **37 imagens reais do Sentinel-2** de duas safras. A data da demonstração é **24/12/2025**, em pleno vigor da soja.

![Painel da safra](docs/telas/painel-d.jpg)

## Sumário

1. [Como rodar](#1-como-rodar)
2. [Como apresentar em 5 minutos](#2-como-apresentar-em-5-minutos)
3. [Telas](#3-telas)
4. [Requisitos atendidos](#4-requisitos-atendidos)
5. [Casos de uso](#5-casos-de-uso)
6. [O que é real e o que é exemplo](#6-o-que-é-real-e-o-que-é-exemplo)
7. [Arquitetura](#7-arquitetura)
8. [Estrutura do código](#8-estrutura-do-código)
9. [Atualizar os dados da fazenda](#9-atualizar-os-dados-da-fazenda)
10. [Publicar na Vercel](#10-publicar-na-vercel)
11. [Limitações conhecidas](#11-limitações-conhecidas)

## 1. Como rodar

| Ferramenta | Versão |
|---|---|
| [Node.js](https://nodejs.org/) | 20 ou mais nova (testado na 24) |
| Navegador | Chrome, Edge, Firefox ou Safari atual, com WebGL |
| Internet | para o fundo de satélite, o relevo e a previsão do tempo |

```bash
git clone https://github.com/oThiagoBraziellas/EngenhariaDeRequisitos.git
cd EngenhariaDeRequisitos/Unidade5/MVP
npm install
npm run dev
```

Abra o endereço que o terminal mostrar (normalmente http://localhost:5173). Para entrar direto, sem passar pela tela de entrada, use http://localhost:5173/?demo.

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Confere os tipos e gera o site em `dist/` |
| `npm run preview` | Serve a versão de `dist/` como em produção |
| `npm run lint` | Análise estática (oxlint) |

No celular, na mesma rede Wi-Fi: `npm run dev -- --host` e abra o endereço `Network`. Câmera e GPS só funcionam em HTTPS (versão publicada).

## 2. Como apresentar em 5 minutos

1. **Entrada:** qualquer e-mail e senha entram; os campos já vêm preenchidos. O código de 6 dígitos também vem pronto. Dá para mostrar criar conta, esqueci a senha e entrar com código.
2. **Painel:** área, talhões, alertas e inspeções; vigor por talhão; rota de hoje; clima; "Hoje no campo" com a janela de pulverização; saúde da lavoura; fases da safra; custos e margem.
3. **Mapa:** a fazenda no satélite com os talhões coloridos pelo vigor e os alfinetes dos alertas (cor por tipo: praga, doença, água, falha, daninha). Troque a camada para **Uso do solo** ou **Desmatamento**, use as ferramentas de medir e marque um alfinete com foto.
4. **Talhões:** ranking de vigor comparado com as lavouras vizinhas, filtros e cartões com zonas, água e risco de praga.
5. **Talhão 11:** percorra as abas **Visão geral, Mapas, Pragas, Água, Solo, Relevo e Operações**. Em Mapas, compare duas datas com a cortina e exporte a prescrição. No topo, gere o **PDF do talhão**.
6. **Campo:** siga a rota, chegue ao ponto e registre a inspeção.

## 3. Telas

| Tela | O que tem |
|---|---|
| **Entrada** | Radar animado, entrar com e-mail e senha, código por SMS, segundo passo do administrador, esqueci a senha, criar conta com aceite dos termos e cadastro da fazenda |
| **Painel** | Números da safra, vigor por talhão, rota de hoje, clima, janela de pulverização, alertas abertos, saúde da lavoura, fases da safra, culturas, custos e insumos |
| **Mapa da fazenda** | Camadas Vigor, Satélite, Alertas, Uso do solo e Desmatamento; satélite ou mapa com estradas; medir distância, área, perfil do terreno e coordenada; alfinetes livres com foto; reserva legal do CAR; lista de talhões e comparação |
| **Talhões** | Ranking de vigor com a média da região e a água na planta, filtros, ordenação por urgência, cartões com zonas de manejo |
| **Talhão · Visão geral** | Vigor, cor real, zonas, estresse hídrico e relevo; linha do tempo da safra; números; "O que fazer esta semana"; curva de vigor; diagnóstico |
| **Talhão · Mapas** | NDVI, NDWI, NDRE, MSAVI, zonas e cor real, com opacidade e legenda em hectares; duas safras; cortina para comparar datas; prescrição em taxa variável exportada em Shapefile, ISOXML, GeoJSON, KML e PDF |
| **Talhão · Pragas** | Monitoramento integrado (MIP): pontos de amostragem ajustáveis, mapa de calor, histórico, nível de controle editável (Embrapa) e registro de amostragem; alertas da IA; risco pelo clima |
| **Talhão · Água** | Curva do NDWI, balanço hídrico, mapa de água na planta, previsão de 7 dias e janela de pulverização por hora |
| **Talhão · Solo** | Grade de amostragem, laudo editável, mapa interpolado por atributo e cálculo de calagem |
| **Talhão · Relevo** | Altitude, caminhos da água, curvas de nível, 3D, declividade e erosão, perfil do terreno e exposição |
| **Talhão · Operações** | Plantio e estádio estimado, custos e margem, rotação de culturas, caderno de campo, registrar operação, estoque, importar mapa de colheita, John Deere Operations Center (simulado) |
| **Alertas** | Lista por prioridade com evidência e ação recomendada |
| **Campo** | Rota pelo menor caminho, navegação até o ponto e inspeção com foto |
| **Perfil** | Dados da conta, fazenda, notificações, unidades, baixar e apagar dados |

| Entrada | Mapa da fazenda |
|---|---|
| ![Entrada](docs/telas/entrar-d.jpg) | ![Mapa](docs/telas/mapa-d.jpg) |
| **Talhões** | **Talhão · Visão geral** |
| ![Talhões](docs/telas/talhoes-d.jpg) | ![Talhão](docs/telas/talhao-d.jpg) |
| **Mapas e prescrição** | **Pragas (MIP)** |
| ![Mapas](docs/telas/mapas-d.jpg) | ![Pragas](docs/telas/pragas-d.jpg) |
| **Água** | **Solo** |
| ![Água](docs/telas/agua-d.jpg) | ![Solo](docs/telas/solo-d.jpg) |
| **Relevo** | **Operações** |
| ![Relevo](docs/telas/relevo-d.jpg) | ![Operações](docs/telas/operacoes-d.jpg) |
| **Alertas** | **Perfil** |
| ![Alertas](docs/telas/alertas-d.jpg) | ![Perfil](docs/telas/perfil-d.jpg) |

No celular o menu vira hambúrguer e cada tela ocupa a largura toda:

| Painel | Mapa | Talhão |
|---|---|---|
| ![Painel no celular](docs/telas/painel-m.jpg) | ![Mapa no celular](docs/telas/mapa-m.jpg) | ![Talhão no celular](docs/telas/talhao-m.jpg) |

## 4. Requisitos atendidos

Requisitos da [seção 5 do pitch](../README.md#5-requisitos-do-produto). **Feito** = funciona no app; **Parcial** = funciona com parte simulada; **Simulado** = a tela existe, sem modelo real; **Fora do MVP** = ficou para depois.

| ID | Requisito | MoSCoW | Situação | Onde está |
|---|---|:-:|:-:|---|
| RF01 | Cadastro e login | Must | Parcial | Entrada (sem servidor, aceita qualquer conta) |
| RF02 | Cadastrar a fazenda | Must | Feito | Criar conta → Nova fazenda; Perfil → Fazenda |
| RF03 | Desenhar os talhões | Must | Feito | Mapa → Talhão (com contorno sugerido pelo satélite) |
| RF04 | Cultura e safra | Must | Feito | Talhão → Operações → Plantio |
| RF05 | Imagens sem nuvem | Must | Feito | 37 passagens com até 8% de nuvem |
| RF06 | Índices de cada talhão | Must | Feito | NDVI, NDWI, NDRE e MSAVI em Mapas |
| RF07 | Detectar áreas fora do padrão | Must | Feito | Zonas de manejo e manchas reais nas imagens |
| RF08 | Classificar tipo e severidade | Must | Simulado | Alfinetes por tipo e confiança |
| RF09 | Prever risco de pragas | Must | Parcial | Risco pelo clima real; MIP |
| RF10 | Rota do dia | Must | Feito | Campo |
| RF11 | Inspeção com foto | Must | Feito | Campo; alfinetes com foto |
| RF12 | Recalibrar o modelo | Should | Fora do MVP | |
| RF13 | Alerta push | Should | Parcial | Perfil → Notificações; app instalável |
| RF14 | GPS até o ponto | Should | Parcial | Campo |
| RF15 | Histórico do talhão | Should | Feito | Duas safras, caderno de campo, rotação |
| RF16 | Convidar agrônomo | Should | Fora do MVP | O MVP é só do administrador |
| RF17 | Resumo do dia | Should | Feito | "O que fazer esta semana" |
| RF18 | Administrar modelos | Should | Fora do MVP | |
| RF19 | Alertas por WhatsApp | Could | Parcial | Perfil → Notificações |
| RF20 | Relatório em PDF | Could | Feito | PDF de uma página por talhão; PDF da prescrição |
| RF21 | Importar o CAR | Could | Feito | Mapa → Uso do solo → Importar reserva legal / APP |
| RF22 | Uso do solo | Could | Feito | Mapa → Uso do solo e Desmatamento |
| RF23 | Relevo | Could | Feito | Talhão → Relevo |
| RF24 | Chat com IA | Could | Fora do MVP | |
| RF25 a RF27 | Drone, cooperativas, defensivo | Won't | Fora do MVP | |

| ID | Requisito não funcional | Como o MVP atende |
|---|---|---|
| RNF01 | Uso sem internet | App instalável que guarda as telas e as imagens já abertas |
| RNF02 | Rápido no celular | Cálculos feitos no próprio aparelho |
| RNF03 | Uso sem treinamento | Abas por assunto, linguagem do campo, "o que fazer" em cada talhão |
| RNF04 | Proteção dos dados (LGPD) | Dados só no aparelho; baixar e apagar em Perfil |
| RNF05 | Comunicação criptografada | Publicado só por HTTPS |

## 5. Casos de uso

### UC01 · Ver o que fazer na fazenda hoje

1. Entrar e abrir o **Painel**.
2. Ver os alertas abertos e a janela de pulverização de hoje.
3. Abrir o talhão mais urgente no **Mapa** ou em **Talhões**.
4. Ler "O que fazer esta semana" e abrir a aba indicada (Pragas, Água, Mapas).
5. Ir ao **Campo**, seguir a rota e registrar a inspeção.

**Alternativos:** sem alerta, o talhão mostra "Nada urgente"; imagem com nuvem é descartada e vale a última limpa; sem internet, o app abre com o que já foi visto.

### UC02 · Gerar a prescrição em taxa variável

1. Abrir o talhão → **Mapas**.
2. Ver as 5 zonas de manejo e a área de cada uma.
3. Ajustar a dose de semente, adubo e calcário por zona.
4. Comparar com a taxa fixa.
5. Exportar em Shapefile, ISOXML, GeoJSON, KML ou PDF para o monitor da máquina.

## 6. O que é real e o que é exemplo

**Real:**
- 37 passagens do Copernicus Sentinel-2 L2A (Microsoft Planetary Computer) nas safras 2024/25 e 2025/26, com NDVI, NDWI, NDRE e MSAVI a ~20 m.
- Manchas de vigor baixo, zonas de manejo, uso do solo e desmatamento calculados nessas imagens.
- Clima dos últimos 14 dias e previsão de 7 dias (Open-Meteo).
- Relevo dos Terrain Tiles (AWS): altitude, declividade, curvas de nível e caminhos da água.
- Área, perímetro e medições por coordenadas; exportação em Shapefile, ISOXML, GeoJSON e KML.

**Exemplo (marcado na tela):** tipo de alerta da IA, amostragens do MIP, laudo de solo, caderno de campo, custos, estoque, reserva legal e John Deere Operations Center.

Não há servidor: o que o usuário registra fica no navegador (localStorage).

## 7. Arquitetura

```mermaid
flowchart TB
    subgraph Fontes
        S2["Copernicus Sentinel-2"]
        OM["Open-Meteo"]
        TT["Terrain Tiles"]
        CAR["CAR (SICAR)"]
    end
    subgraph Preparo["Preparo dos dados (scripts/monta-fazenda.py)"]
        IDX["Índices e máscara de nuvem"] --> ZON["Manchas e zonas"]
    end
    subgraph App["App web (este MVP)"]
        UI["React + MapLibre"]
        CALC["Cálculos no aparelho<br/>balanço hídrico, MIP, calagem, relevo, prescrição"]
        SW["Service worker (sem sinal)"]
    end
    S2 --> IDX
    ZON --> UI
    OM --> CALC
    TT --> CALC
    CAR --> UI
    UI <--> CALC
    UI --> SW
```

**Pilha:** Vite 8, React 19, TypeScript, Tailwind 4, MapLibre GL 6, Motion, ícones Lucide e fonte Inter.

## 8. Estrutura do código

```text
MVP/
├── public/
│   ├── cenas/        # imagens de cor real e NDVI das datas-chave
│   ├── grades/       # grades de NDVI das datas-chave
│   ├── indices/      # NDVI, NDWI, NDRE e MSAVI de todas as passagens + indice.json
│   ├── manifest.webmanifest, sw.js, icones
├── scripts/
│   └── monta-fazenda.py   # baixa e prepara os dados da fazenda
└── src/
    ├── App.tsx            # menu lateral, topo, busca e rotas
    ├── comp/              # Mapa, peças comuns, medir, alfinetes
    ├── lib/               # dados, estado, índices, análise, relevo, solo, MIP, previsão, exportação, PDF
    ├── data/              # dados da fazenda (JSON)
    └── telas/             # uma tela por arquivo; talhao/ tem as abas
```

## 9. Atualizar os dados da fazenda

O script baixa as imagens e o clima e reescreve `src/data/` e `public/`:

```bash
uv run --no-project --with rasterio --with numpy --with pystac-client \
  --with planetary-computer --with pillow python -I scripts/monta-fazenda.py .
```

A área e os talhões ficam no começo do script. Se o servidor de desenvolvimento estiver aberto, reinicie depois.

## 10. Publicar na Vercel

1. Em [vercel.com](https://vercel.com), **Add New → Project** e importe este repositório.
2. **Root Directory:** `Unidade5/MVP`.
3. Build `npm run build`, pasta `dist` (a Vercel detecta sozinha).

## 11. Limitações conhecidas

- Sem servidor: cada pessoa vê a própria cópia dos dados.
- Uma fazenda de exemplo; os talhões foram traçados sobre a imagem.
- Tipo de alerta, MIP, solo e custos são exemplos; o risco de praga usa regras de clima.
- Fundo de satélite, relevo e previsão precisam de internet.

---

Dados: Copernicus Sentinel-2 (ESA), Microsoft Planetary Computer, Open-Meteo, Esri World Imagery, Mapzen Terrain Tiles (AWS), OpenStreetMap e CARTO.
