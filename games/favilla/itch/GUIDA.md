# Pubblicare Favilla su itch.io

Tempo: circa 15 minuti. Il gioco esce gratis, con donazione facoltativa.

## 1. Crea la pagina

Accedi a itch.io, poi **Upload new project**. Compila così:

| Campo | Valore |
|---|---|
| Title | Favilla and the Stolen Lullaby |
| Project URL | favilla |
| Short description | A fairy-tale 3D platformer about a little spark, a singing whale and a King who can't sleep. |
| Classification | Games |
| Kind of project | **HTML** |
| Release status | In development (così è chiaro che cerchi pareri) |
| Pricing | $0 or donate, suggerita $3 |
| Genre | Platformer |
| Tags | 3d, cute, fantasy, cartoon, fairy-tale, singleplayer, colorful, story-rich, gamepad, family-friendly |
| AI generation disclosure | **Yes**, poi Graphics, Sound, Text & Dialog, Code. Senza questa dichiarazione la pagina può sparire dalle ricerche |

## 2. Carica i file

- **Uploads:** `favilla-itch.zip`, poi spunta *This file will be played in the browser*.
- **Cover image:** `cover.png`
- **Screenshots:** la cartella `schermate`. Le prime tre sono quelle che si vedono di più.
- **Gameplay video:** itch.io accetta solo un link. Carica `trailer.mp4` su YouTube e incolla l'indirizzo.

## 3. Embed options

| Opzione | Valore |
|---|---|
| Embed | **Click to launch in fullscreen** |
| Mobile friendly | Sì, orientamento Landscape |
| Fullscreen button | Sì |

Se preferisci il gioco dentro la pagina, scegli *Embed in page* con 1280 × 720.

## 4. Aspetto (Edit theme)

| Voce | Colore |
|---|---|
| Background | `#241248` |
| Background 2 | `#3a1c70` |
| Text | `#fff8ea` |
| Links, Buttons | `#ffb52e` |
| Banner | `banner.png` |

## 5. Prova prima di aprire al pubblico

Lascia la visibilità su **Draft** e salva. Da *View page*:

- [ ] gioca il primo livello dal computer, con l'audio;
- [ ] gioca il primo livello dal telefono;
- [ ] ricarica la pagina e controlla che i progressi ci siano ancora;
- [ ] passa da English a Italiano dal titolo.

Quando è tutto a posto: **Public**. Per ricevere donazioni completa anche *Settings → Payment* e *Tax information*.

## Testo della pagina

Copia da qui in giù nel campo **Description**.

---

**Someone stole the lullaby. Sing it back.**

Elsewhere is a land that rides on the back of Grandma Whale, and she only flies while she sings. King Yawn hasn't slept in a thousand years. One bad night he stole her song and scattered the notes to the wind.

You are Favilla, a spark from the last lamp still burning. You can't beat a tired King. But maybe you can sing him to sleep.

**What's inside**

- 17 stages in four acts: floating meadows, a candy land, a deep sea, a clock tower, frozen peaks, a star forge, the Moon, a singing cave
- 4 big bosses you soothe instead of defeating
- Double jump, Flame Dash, glide, wall jump, swinging vines, a baby whale to ride, and a new idea in every stage
- 39 hidden dreams that unlock new flame colours
- Grades, note chains, and a ghost of your best run to race
- Gentle mode: no damage, just the story
- English and Italian

**Controls**

- Keyboard: arrows or A D to run, Space to jump, X or Shift to dash, Esc to pause
- Gamepad: stick, A to jump, X to dash
- Touch: stick on the left, buttons on the right. Turn your phone sideways

Your progress is saved in your browser. The first load is about 13 MB.

**I'd love your feedback.** Where did you get stuck? Which stage was your favourite? Tell me in the comments, with your device if it ran slowly.

*Made with AI assistance: code, art, music and writing. Built with three.js and Blender. Font: Grandstander (SIL Open Font License).*

---

## Testo in italiano (facoltativo, sotto l'inglese)

**Qualcuno ha rubato la ninna nanna. Ricantala.**

Altrove vive sul dorso di Nonna Balena, che vola solo finché canta. Re Sbadiglio non dorme da mille anni, e in una notte storta le ha rubato la canzone e ne ha sparso le note nel vento.

Tu sei Favilla, una scintilla dell'ultimo lampione ancora acceso. Un Re così stanco non si può sconfiggere. Forse, però, si può addormentare.

Diciassette tappe, quattro boss, trentanove sogni nascosti e una modalità serena per chi vuole solo la storia. Gioco completo in italiano: la lingua si cambia dal titolo.

## Post per farlo conoscere

> I made a fairy-tale platformer about a spark who has to sing a sleepless King back to sleep. It's free, runs in your browser, and I'd really like to know where you get stuck. [link]

Mettilo nel forum *Release Announcements* di itch.io, insieme al trailer. Su Reddit leggi prima le regole di ogni comunità: molte limitano l'autopromozione e i contenuti creati con l'IA.

## Aggiornare il gioco

```bash
npm run itch
```

Crea di nuovo `favilla-itch.zip`. Caricalo nella stessa pagina al posto del vecchio: i progressi dei giocatori di solito restano.
