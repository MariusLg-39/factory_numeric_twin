# Factory Twin — jumeau numérique d'une ligne de production de RAM

Factory Twin est une application web qui représente en 3D une usine de fabrication de mémoire DRAM.
On y crée des lignes de production, on y place des machines (bras robots, convoyeurs, équipements de salle blanche),
on règle leurs paramètres et on suit leur état (en marche, arrêtée, en maintenance, en panne).

Le projet est réalisé dans le cadre d'un projet fullstack : un backend ASP.NET Core avec une API REST et une
base PostgreSQL, et un frontend Vue 3 avec un éditeur 3D basé sur Three.js.

---

## Sommaire

1. [Le procédé modélisé](#le-procédé-modélisé)
2. [Fonctionnalités](#fonctionnalités)
3. [Architecture et technologies](#architecture-et-technologies)
4. [Installation](#installation)
5. [Première connexion](#première-connexion)
6. [Utilisation](#utilisation)
7. [Ce qu'il manque / limites connues](#ce-quil-manque--limites-connues)
8. [Utilisation de l'IA dans le projet](#utilisation-de-lia-dans-le-projet)

---

## Le procédé modélisé

L'usine suit les grandes étapes de fabrication d'une barrette de RAM :

```
Silicium → Fabrication du wafer → Nettoyage → Oxydation / dépôt de couches → Photolithographie
→ Gravure → Implantation ionique → Dépôt / métallisation → CMP → Contrôles métrologiques
→ (répétition de nombreux cycles) → Test du wafer → Découpe du wafer → Packaging des puces DRAM
→ Test final → Assemblage des modules → Test du module → RAM terminée
```

Chaque étape a un modèle 3D de machine dans le catalogue de l'application.

---

## Fonctionnalités

- **Authentification** : connexion par JWT (jeton d'accès et jeton de rafraîchissement), rôles *Admin* et *User*,
  mot de passe provisoire à changer obligatoirement à la première connexion.
- **Tableau de bord** : nombre de lignes, de machines et de modèles, état des machines par ligne, et étapes
  du procédé DRAM déjà présentes dans le catalogue.
- **Lignes de production** : création, modification, suppression.
- **Catalogue de machines** : modèles avec leur fichier 3D (`.glb`) et leurs paramètres par défaut.
  Les modèles peuvent être importés ou **générés automatiquement** (bras robot, convoyeurs, et les 16 équipements
  de la ligne RAM). Le bouton **Ajouter la ligne RAM** crée tous les équipements d'un coup.
- **Machines** : liste filtrable par ligne, statut, duplication, paramètres propres à chaque machine.
- **Éditeur 3D** : placement des machines dans l'usine (déplacer, pivoter, grille magnétique), bibliothèque de
  modèles, inspecteur de la machine sélectionnée, animations, colonne lumineuse qui suit le statut.
- **Bras robot programmable** : points de prise et de dépose réglables, ou choisis en cliquant dans la scène.
- **Utilisateurs** (admin) : création de comptes avec mot de passe provisoire, suppression.

---

## Architecture et technologies

```
ProjetFullstack/
├── Backend/                 API ASP.NET Core (.NET 9)
│   ├── Controller/          Routes /api/...
│   ├── Services/            Logique métier
│   ├── Data/                DbContext, création de l'admin initial
│   ├── Models/ DTO/         Entités et objets échangés
│   └── Migrations/          Migrations Entity Framework
├── Backend.Tests/           Tests unitaires (xUnit + Moq)
└── Frontend/factory_twin_front/   Application Vue 3
    └── src/
        ├── components/      Une page ou un bloc par dossier (.vue + .ts + .css)
        ├── models3D/        Génération procédurale des modèles 3D, cinématique du robot
        ├── services/        Appels à l'API (axios)
        └── router/          Routes et garde d'authentification
```

| Partie | Technologies |
|---|---|
| Backend | ASP.NET Core 9, Entity Framework Core, PostgreSQL (Npgsql), ASP.NET Identity, JWT |
| Frontend | Vue 3, TypeScript, Vite, PrimeVue 4, Vue Router, Axios |
| 3D | Three.js (rendu, contrôles, export / import glTF) |
| Tests | xUnit, Moq |

---

## Installation

### Prérequis

- .NET SDK 9
- Node.js 20 ou plus récent, et npm
- PostgreSQL
- L'outil Entity Framework : `dotnet tool install --global dotnet-ef`

### 1. Base de données

Créer une base PostgreSQL, puis renseigner la chaîne de connexion dans `Backend/appsettings.json` :

```json
"ConnectionStrings": {
  "DefaultConnection": "Host=localhost;Port=5432;Database=factory_twin;Username=admin;Password=admin"
}
```

### 2. Backend

Le secret JWT n'est pas dans le dépôt. On le définit avec les *user-secrets* (au moins 32 caractères) :

```bash
cd Backend
dotnet user-secrets set "Jwt:Secret" "une-longue-chaine-secrete-de-32-caracteres-minimum"
dotnet ef database update
dotnet run
```

L'API écoute sur `http://localhost:5298` (Swagger disponible sur `/swagger` en développement).

> Les fichiers `appsettings*.json` sont listés dans `.gitignore`. Si vous avez déjà vos propres versions,
> ajoutez-y la section `InitialAdmin` décrite plus bas.

### 3. Frontend

```bash
cd Frontend/factory_twin_front
npm install
```

Créer un fichier `.env` qui indique l'adresse de l'API :

```
VITE_API_URL=http://localhost:5298/api
```

Puis lancer le serveur de développement :

```bash
npm run dev
```

L'application est disponible sur `http://localhost:5173` (seule origine autorisée par le CORS du backend).

Autres commandes utiles : `npm run build` (vérification des types + build), `npm run lint`, `npm run format`.

---

## Première connexion

Au premier démarrage, le backend crée les rôles et un compte administrateur à partir de la section
`InitialAdmin` de la configuration (`Backend/Data/IdentitySeeder.cs`) :

| Environnement | Identifiant | Mot de passe provisoire |
|---|---|---|
| Développement (`appsettings.Development.json`) | `admin@factory-twin.com` | `FactoryTwin#2026` |
| Production (`appsettings.json`, mot de passe vide) | `admin@factory-twin.com` | généré au hasard, écrit **une seule fois** dans les logs du serveur |

Ces valeurs peuvent aussi venir des variables d'environnement `InitialAdmin__Email` et `InitialAdmin__Password`.

À la première connexion, l'application demande de choisir un nouveau mot de passe (12 caractères minimum,
majuscule, minuscule, chiffre et caractère spécial). Tant que ce n'est pas fait, l'API refuse toutes les routes
sauf `/api/auth/*`. Les comptes créés par un administrateur suivent la même règle.

> Si le compte `admin@factory-twin.com` existe déjà dans la base, il n'est pas modifié et garde son ancien
> mot de passe. Supprimez-le ou changez l'e-mail `InitialAdmin` pour recréer un compte initial.

---

## Utilisation

### Préparer le catalogue

1. Ouvrir **Catalogue** et cliquer sur **Ajouter la ligne RAM** : les équipements de chaque étape,
   un bras robot et un convoyeur sont générés et ajoutés.
2. On peut aussi créer un modèle à la main : importer un fichier `.glb`, ou en générer un
   (bras robot, convoyeur droit / incliné / courbe / réglable, équipements RAM) en choisissant ses dimensions.

### Construire l'usine

1. Créer une ou plusieurs **lignes de production**.
2. Ouvrir l'**Éditeur 3D**, choisir la ligne dans « Ajouter dans », puis glisser un modèle de la bibliothèque
   dans la scène.
3. Sélectionner une machine pour la déplacer ou la faire pivoter, modifier sa position exacte, son échelle,
   sa ligne et son statut dans l'inspecteur.

Raccourcis : clic pour sélectionner, glisser pour tourner la vue, clic droit pour déplacer la vue,
molette pour zoomer, `Ctrl+D` pour dupliquer, `Suppr` pour supprimer, `Échap` pour désélectionner.

### Statuts et animations

Une machine s'anime seulement quand son statut est **En marche**. La colonne lumineuse des équipements suit
le statut : vert en marche, orange quand la machine est arrêtée (clignote en maintenance), rouge clignotant
en panne. Le paramètre **Vitesse** règle la vitesse de bande des convoyeurs (m/s) ou la cadence des robots et
des équipements (%).

### Programmer un bras robot

Quand un bras robot est sélectionné, la rubrique **Programme prise / dépose** permet de régler :

- les points de **prise** et de **dépose** (X devant, Z sur le côté, Y hauteur de la surface), dans le repère
  du robot : les points suivent le robot si on le déplace ;
- l'**orientation** de la pièce à chaque point ;
- la **hauteur d'approche** (le robot descend et remonte verticalement) ;
- **Pointer dans la scène** : le prochain clic sur une surface (convoyeur, machine, sol) devient le point.

Dans la scène, le point de prise est en vert, le point de dépose en bleu, et un point hors de portée
(environ 1,3 m) passe en rouge. Le programme est enregistré dans les paramètres de la machine
(`Prise X`, `Dépose Z`, `Approche`…).

---

## Ce qu'il manque / limites connues

- **Animations du bras robot avec des positions personnalisées** : dans l'éditeur 3D, l'animation ne
  fonctionne pas correctement quand on règle des points de prise ou de dépose différents des positions
  par défaut. Le calcul des angles du bras (`src/models3D/robotKinematics.ts`) et le cycle
  (`src/models3D/robotProgram.ts`, `components/FactoryEditorComponent/robotRig.ts`) sont à corriger.
- **Pas d'anticollision** : le robot va en ligne droite d'un point à l'autre, sans éviter les machines voisines.
- **Simulation du flux** : les pièces ne circulent pas réellement d'une machine à l'autre ; chaque machine est
  animée de son côté, sans lien entre les étapes ni calcul de production.
- **Page Produits** : elle affiche encore des données d'exemple écrites dans le code, elle n'est pas reliée à l'API.
- **Journaux des machines** : l'API expose des logs (`MachineLogController`) mais le frontend ne les affiche pas.
- **Tests backend** : une partie des tests de `Backend.Tests` n'est plus à jour avec les services
  (par exemple le constructeur de `UserService`) et ne compile plus.
- **Modèles 3D simplifiés** : les équipements générés sont des représentations schématiques, pas des
  reproductions fidèles des machines réelles.

---

## Utilisation de l'IA dans le projet

Nous avons utilisé l'IA dans certaines parties du projet, et nous préférons être clairs sur lesquelles.

**Fait à la main**
- Tout le **backend** : API, services, base de données, authentification.
- Le **fonctionnement des composants du frontend** : pages, logique, appels à l'API, routage.

**Fait avec l'aide de l'IA**
- **L'éditeur 3D et la génération procédurale des modèles 3D.** Notre expérience de Three.js se limitait à des
  choses basiques (afficher une scène, quelques objets). L'IA nous a permis d'aller plus loin : génération des
  modèles, animations, sélection et déplacement dans la scène, cinématique du bras robot. Elle nous a aussi
  servi à approfondir nos connaissances de Three.js, en nous expliquant les notions au fur et à mesure.
- **Le CSS et le design de l'interface.** Notre équipe se compose d'un développeur surtout orienté backend et
  de deux automaticiens : le design frontend n'est pas notre point fort. L'IA nous a aidés à améliorer le style
  général de l'application.
