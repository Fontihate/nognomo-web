<div align="center">

# 🛡️ NO GNOMO Web

![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black) ![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white) ![GitHub Pages](https://img.shields.io/badge/GitHub_Pages-222222?style=for-the-badge&logo=githubpages&logoColor=white)

**[Ver la web →](https://fontihate.github.io/nognomo-web/)**

</div>

La web de la guild NO GNOMO en World of Warcraft (WoW Forever): el equipo de cada jugador, las listas de mejores objetos, el calendario de raids y las calculadoras para preparar cada personaje.

> **English:** Website of a World of Warcraft guild: player gear, best-in-slot lists, raid calendar and stat calculators. Plain HTML, CSS and JavaScript on GitHub Pages, with data published automatically by a Discord bot.

![Calculadora de hechizos](docs/hechizos.png)

## ✨ Qué tiene

- **Healers, tanks y DPS:** equipo de cada jugador, encantamientos y comparación con las listas BIS.
- **Calculadora de hechizos:** qué rango de cada cura conviene según tus stats y talentos.
- **Planificador:** prepara un equipo y mira cuánto mejora.
- **Calendario:** raids y apuntados.
- **Zona privada** (Preparación): con contraseña; las páginas se publican cifradas. El Ratómetro (de Bladorz) está fuera: el menú enlaza a https://soflokos.github.io/ratometro/ (2026-12-21).

## 🧭 Cómo funciona

```mermaid
flowchart LR
    D([Discord]) --> B[Bot en Python] --> Q[(SQLite)]
    L[Warcraft Logs] --> B
    S[Simulador WoWSims] --> B
    B -->|JSON y git push| G[GitHub Pages] --> N([Navegador])
```

El bot recoge los datos y publica archivos JSON. La web es estática, sin servidor ni *framework*: todo se calcula en el navegador.

## 🧪 Pruebas

```bash
bash pruebas/probar_web.sh     # la web entera en un navegador, con Docker
node pruebas/test_roles.js
node pruebas/test_guild.js
```

## 🙌 Créditos

La sección de Healers nace del trabajo de **Nardur**, y los informes de raid, del kit de **Bladorz**. Datos de [WoWSims](https://github.com/wowsims/forever) y [Warcraft Logs](https://www.warcraftlogs.com/). World of Warcraft es una marca de Blizzard Entertainment; este proyecto no tiene relación con ella.
