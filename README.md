# Dakar Real Estate — JAMM Immobilier

A Remotion video composition for the 35-second vertical TikTok comparing what 300,000 CFA rents in 5 Dakar neighborhoods.

## Requirements

- Node.js 18+ (20 or 22 recommended)
- A working Chrome / Chromium install (Remotion will download one on first run)

## Setup

```bash
cd dakar-real-estate
npm install
```

First install takes a minute or two — it pulls Remotion (~175 packages).

## Interactive preview

```bash
npm run preview
```

This opens **Remotion Studio at http://localhost:3000** with:
- Live preview of the composition
- Scrub through frames
- Edit code in your editor and see changes hot-reload
- Render any sub-range to MP4 from the UI

## Render to MP4 from the command line

```bash
npm run build
```

Outputs `out/dakar-real-estate.mp4` (1080×1920, 30fps, ~35s, ~14 MB).

## Project structure

```
src/
├── index.ts              # registerRoot entry point
├── Root.tsx              # registers the Composition (id: DakarRealEstate)
├── Main.tsx              # sequences intro → 5 sections (with transitions) → outro
├── styles/theme.ts       # JAMM brand colors + typography
├── data/neighborhoods.ts # All copy (FR + Wolof), rents, accents, map pins, pros/cons
├── components/
│   ├── Intro.tsx              # 3s opener with 300.000 CFA reveal
│   ├── NeighborhoodSection.tsx # one of 5 neighborhood blocks
│   ├── ApartmentScene.tsx     # SVG building + skyline + sun + atmosphere
│   ├── MapPin.tsx             # Dakar peninsula outline + animated pin
│   ├── PriceTag.tsx           # animated rent card with count-up
│   ├── ProsCons.tsx           # bilingual pros/cons stacked layout
│   ├── Transition.tsx         # diagonal wipe between sections
│   └── Outro.tsx              # "Lequel TOI..." + neighborhood grid + JAMM logo
public/
├── jamm-logo.jpeg        # original JAMM Immobilier logo
└── jamm-logo-trim.png    # trimmed banner version used in video
```

## Common edits

**Change copy / pros / cons** → `src/data/neighborhoods.ts`

**Adjust pacing** → `src/Main.tsx` (top constants): `INTRO_DURATION`, `SECTION_DURATION`, `OUTRO_DURATION`. Units are frames at 30fps.

**Change colors** → `src/styles/theme.ts`

**Swap logo** → drop a new file in `public/` and update the `staticFile('...')` calls in `Intro.tsx` and `Outro.tsx`.

**Add background music** → in `Main.tsx`, import `Audio` and `staticFile`, then:

```tsx
import { Audio, staticFile } from 'remotion';
// inside <AbsoluteFill>
<Audio src={staticFile('music.mp3')} />
```

Put the audio file in `public/`.

## Conseils Jamm Immo en français

Les nouveaux conseils arrivent dans le workflow `render-social-tip.yml` sous le contrat `jamm-tip-render-v2`. Le renderer reprend les cinq phrases du sujet, puis ajoute les éléments V11 de marque, les services, les deux outils et les coordonnées officielles. Le visuel varie selon le sujet. Les plans sur l’eau ne s’affichent que lorsqu’ils correspondent au conseil prononcé. Les sorties V1 déjà engagées conservent leur renderer.

Le master V11 est vertical, en 1080 × 1920 à 30 images par seconde. Une seule prise Algenib couvre le conseil et les coordonnées. L’alignement local mesure les débuts de scène, contrôle le site et le numéro complets et cale les sous-titres français. Le cadre final conserve le site, le téléphone et les quatre comptes. Le rendu est livré au Worker pour validation éditoriale. Les logs et artefacts du dépôt public ne diffusent pas les nouveaux brouillons.

La variable GitHub Actions `TIPS_V11_ASSISTANT_PUBLIC=true` ajoute la démo générale de l’Assistant Jamm. L’activer après vérification de sa présence sur la vitrine. Les trois exemples montrent une estimation, la recherche d’une annonce et la prise de contact avec un conseiller.

La CI de PR exécute les tests de contrat et d’alignement sans Gemini. Pour une recette locale avec une piste déjà disponible, la fonction `renderTipV11` accepte `localNarration` et passe la piste par le même alignement et le même export.

### Couverture éditoriale hors ligne

Le même script produit une couverture verticale de 1080 × 1920 à partir du master V11 scellé et de la photo du sujet choisie en amont. Il lui faut un Chromium local et le SHA-256 attendu de son exécutable. La photo doit être un JPEG ou un PNG fixe et opaque.

```bash
TIP_COVER_BROWSER_SHA256="$browser_sha" node scripts/render-tip-subject-cover.mjs \
  cover-input.json subject.jpg render-dir new-cover-dir "$browser_path"
```

`cover-input.json` porte le contrat `tip-v11-subject-cover-input-v1`, les IDs `job_id` et `post_id`, le `title` final et les SHA-256 `source_script_sha256`, `master_sha256`, `render_manifest_sha256` et `source_visual_sha256`. Le contrat accepte aussi le SHA-256 déjà approuvé `source_visual_pixels_sha256`. Le dossier de rendu contient `tip-<job_id>.mp4` et `tip-<job_id>.manifest.json`. Le titre exact doit correspondre au manifeste du master.

Le script crée `cover.png` et `cover.json`. Conserver les octets de `cover.json` tels quels pour toute vérification de son empreinte. L’empreinte normalisée du visuel s’applique avant recadrage et ajout du titre. Elle couvre la largeur et la hauteur orientées, codées chacune en entier non signé de 32 bits big-endian, puis les pixels RGB8 sRGB opaques sur toute l’image, rangée par rangée. L’approbation du sujet et la livraison appartiennent au système appelant.

Après rattachement du rapport privé du master, l’appelant peut utiliser `deliverTipSubjectCover` avec un transport explicite. Il fournit soit le SHA-256 de sortie approuvé par le job, soit le transport OIDC du run GitHub qui atteste le reçu exact. Le script de rendu s’arrête à l’écriture des deux fichiers locaux.

Une étape GitHub dédiée prépare la demande de couverture à partir du dispatch V11 privé. Elle réutilise `job.postId`, le titre et l’empreinte du script validés, et lie la demande à la tentative et au commit exact du moteur. Le fichier d’entrée de la vidéo garde son format. Pour demander une couverture, fournir `evidence.adviceCover` avec `contract: "tip-v11-subject-cover-input-v1"`, `sourceVisualSha256`, `sourceVisualPixelsSha256` et éventuellement `coverSha256`. La livraison commune confirme le master et le rapport privé avant de livrer la couverture via ses audiences OIDC dédiées.

Le runner lit l’image dans `TIP_COVER_ASSET_DIRECTORY`, sous un nom égal à son SHA-256 sans extension. Ce dossier canonique doit être provisionné avec des illustrations déjà approuvées. Fournir le SHA-256 approuvé de Chromium dans `TIP_COVER_BROWSER_SHA256`. Le renderer vérifie cette empreinte avant de lancer le navigateur déjà préparé par Remotion ou le binaire indiqué par un chemin absolu dans `TIP_COVER_BROWSER_EXECUTABLE`. L’étape est inactive pour les anciens dispatches et donne un résultat distinct du rapport lorsque l’image, le runner ou l’attestation sont indisponibles. Un nouvel essai d’envoi conserve le même reçu, les mêmes octets et le même essai d’origine. Le mini-PC utilise une empreinte finale préapprouvée quand il ne dispose pas de l’identité GitHub du rendu.

Avec `TIP_COVER_PRIVATE_ATTEMPT_SOURCE=true`, la source approuvée est lue via le callback exact de l’essai après confirmation du rapport privé. Le Worker doit autoriser le job, son jeton d’essai et l’identité OIDC du workflow. Le fichier JPEG ou PNG passe par un dossier temporaire privé sous `RUNNER_TEMP`, puis le renderer vérifie les pixels avant de composer le titre et supprime la copie locale. Une panne temporaire de lecture permet un seul rejeu avec le même jeton, après 250 ms. Si la source reste indisponible ou échoue à un contrôle, l’étape optionnelle s’arrête et le rapport reste confirmé.

Pour contrôler ou préparer une illustration déjà revue, utiliser le Chromium local épinglé du runner. Le mode `--inspect` imprime le reçu sans ajouter de fichier au dossier d’illustrations.

```bash
TIP_COVER_BROWSER_SHA256="$browser_sha" node scripts/provision-tip-subject-visual.mjs \
  reviewed-image.jpg --inspect "$browser_path" > visual-receipt.json
TIP_COVER_BROWSER_SHA256="$browser_sha" node scripts/provision-tip-subject-visual.mjs \
  reviewed-image.jpg "$approved_asset_directory" "$browser_path" > staged-receipt.json
```

Le dossier de destination doit déjà exister. L’outil publie les octets d’origine dans le fichier privé `<sourceVisualSha256>` et relit leur contenu. Le reçu `tip-v11-subject-visual-v1` contient les deux SHA-256, le nombre d’octets, le type MIME et les dimensions orientées. Un rejeu du même fichier confirme les octets présents. Un lien symbolique ou un contenu différent à cet emplacement fait échouer l’étape. Les deux runners doivent relire ces mêmes empreintes avec leur navigateur épinglé après la remise autorisée du fichier.

```bash
TIP_COVER_TEST_BROWSER="$browser_path" TIP_COVER_BROWSER_SHA256="$browser_sha" \
  node --test scripts/render-tip-subject-cover.test.mjs
```

### Conseils « Sur le terrain »

Le registre `src/compositions/advice-terrain.json` associe chaque titre exact à une seule photographie et à son empreinte. L’ouverture animée et la couverture PNG native utilisent le même registre. Le titre, le texte, les empreintes du fichier et des pixels doivent correspondre au rendu approuvé. Le registre local ne donne aucune autorisation de diffusion.

Le cadre des photos reste libre. Un indicateur animé sous l’illustration marque l’avancement du chapitre. Chaque plan ajoute des repères synchronisés avec la narration, par exemple le trajet, la délimitation schématique de la parcelle ou la date de préavis. Les chiffres illustratifs ne constituent ni un montant ni une mesure. À défaut de photo enregistrée, le moteur conserve les illustrations animées du sujet ou de l’action prononcée. Les sous-titres, le logo et les textes sont positionnés par destination.

La recette ci-dessous exerce toutes les photos par le chemin de livraison normal V3. Elle simule les médias audio et vidéo, les jetons et les réponses HTTP. Elle vérifie le fichier préparé par le workflow, les trois variantes privées, la confirmation du rapport, la lecture privée du JPEG et le dépôt des octets PNG liés à chaque sujet.

```bash
TIP_COVER_TEST_BROWSER="$browser_path" TIP_COVER_BROWSER_SHA256="$browser_sha" \
  node --import tsx --test --test-name-pattern='reviewed V3' scripts/deliver-tip-destinations.test.mjs
```

Un rapport accepté confirme le rendu. Pour une correction de couverture, vérifier en plus le reçu de stockage du PNG côté Estate Flow avant diffusion. Vérifier ensuite la miniature effectivement choisie par la plateforme.
