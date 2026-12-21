import * as THREE from 'three'
import { cylinderX, cylinderZ, group, lathe, part, roundedBox } from '../helpers'
import type { BuiltModel, SliderMeta, SpinnerMeta } from '../types'
import {
  cabinet,
  duct,
  efem,
  emergencyStop,
  equipmentMeta,
  fabMaterials,
  fan,
  foup,
  hollowCabinet,
  levelers,
  loadPort,
  screen,
  seams,
  setMeta,
  signalTower,
  vent,
  wafer,
  windowPane,
  type FabMaterials,
} from './kit'

// ============================================================
// Équipements de la ligne de production de RAM (DRAM).
// Un constructeur par étape du procédé (voir README) :
//   tirage du lingot → stockage → nettoyage → oxydation → dépôt → photolithographie
//   → gravure → implantation → CMP → métrologie → test wafer → découpe
//   → packaging → test final → assemblage des modules → test des modules
// Les nœuds nommés (Rotor…, Platine…) sont animés par le rig « equipment »,
// la colonne lumineuse suit le statut de la machine.
// ============================================================

type V3 = [number, number, number]

function build(name: string, variant: string, fill: (root: THREE.Group, m: FabMaterials, anim: Anim) => void): BuiltModel {
  const root = group(name)
  const m = fabMaterials()
  const anim: Anim = { spinners: [], sliders: [] }
  fill(root, m, anim)
  setMeta(root, equipmentMeta(variant, anim))
  return { root, animations: [] }
}

interface Anim {
  spinners: SpinnerMeta[]
  sliders: SliderMeta[]
}

// Écran + arrêt d'urgence + colonne lumineuse, presque toutes les machines en ont
function operatorKit(root: THREE.Object3D, m: FabMaterials, front: V3, towerAt: V3, screenSize: [number, number] = [0.42, 0.28]) {
  screen(root, m, screenSize[0], screenSize[1], front, 0.25)
  emergencyStop(root, m, [front[0] + screenSize[0] / 2 + 0.09, front[1] - 0.05, front[2]])
  signalTower(root, m, towerAt)
}

// Module avant bas (0,95 m) avec ports de chargement : laisse voir la vitre au-dessus
function frontPorts(root: THREE.Object3D, m: FabMaterials, ports: number, z: number, depth = 0.5) {
  const width = ports * 0.52 + 0.2
  cabinet(root, m, [width, 0.85, depth], [0, 0, z], m.panel)
  for (let i = 0; i < ports; i++) loadPort(root, m, (i - (ports - 1) / 2) * 0.52, z + depth / 2, i % 2 === 0)
  return width
}

// ------------------------------------------------------------
// 1. Four de tirage Czochralski (lingot de silicium monocristallin)
// ------------------------------------------------------------
export function buildCrystalPuller(): BuiltModel {
  return build('FourTirage', 'tirage', (root, m, anim) => {
    cabinet(root, m, [1.8, 0.9, 1.8], [0, 0, 0], m.panel)
    levelers(root, m, 1.8, 1.8)
    // Chambre du creuset (double paroi refroidie)
    root.add(part(lathe([[0, 0], [0.62, 0], [0.66, 0.05], [0.66, 0.75], [0.6, 0.9], [0.3, 1.0], [0.22, 1.02], [0, 1.02]], 48), m.steel, [0, 0.9, 0]))
    // Hublot de visée
    root.add(part(cylinderZ(0.07, 0.08, 24), m.trim, [0.3, 1.75, 0.5]))
    root.add(part(cylinderZ(0.05, 0.085, 24), m.glass, [0.3, 1.75, 0.5]))
    // Tube de tirage
    root.add(part(new THREE.CylinderGeometry(0.2, 0.2, 2.0, 32), m.steel, [0, 2.95, 0]))
    root.add(part(new THREE.CylinderGeometry(0.23, 0.23, 0.08, 32), m.trim, [0, 1.95, 0]))
    root.add(part(new THREE.CylinderGeometry(0.23, 0.23, 0.08, 32), m.trim, [0, 3.95, 0]))
    // Tête de tirage + moteur (en rotation lente)
    const head = group('Rotor1', root, [0, 4.05, 0])
    head.add(part(roundedBox(0.5, 0.35, 0.5, 0.04), m.shell, [0, 0.18, 0]))
    head.add(part(new THREE.CylinderGeometry(0.1, 0.1, 0.25, 20), m.accent, [0, 0.48, 0]))
    anim.spinners.push({ node: 'Rotor1', axis: 'y', speed: 0.6 })
    // Lingot visible par la fenêtre du tube, qui monte lentement
    const tube = windowPane(root, m, 0.14, 1.2, [0, 2.95, 0.205], 0.015)
    tube.name = 'FenetreTube'
    const ingot = group('Lingot', root, [0, 2.6, 0])
    ingot.add(part(lathe([[0, -0.55], [0.08, -0.5], [0.15, -0.38], [0.15, 0.5], [0.02, 0.62], [0, 0.62]], 32, { hard: false }), m.wafer))
    anim.sliders.push({ node: 'Lingot', axis: 'y', amplitude: 0.25, period: 20 })
    // Armoire de commande
    cabinet(root, m, [0.9, 2.0, 0.7], [1.55, 0, 0.3])
    operatorKit(root, m, [1.55, 1.45, 0.66], [1.8, 2.0, 0.3])
    duct(root, m.steel, [[0.55, 0.6, -0.6], [0.9, 0.6, -0.8], [1.3, 0.4, -0.8]], 0.05)
  })
}

// ------------------------------------------------------------
// 2. Stockeur de FOUP (stock tampon entre les étapes)
// ------------------------------------------------------------
export function buildStocker(): BuiltModel {
  return build('Stockeur', 'stockeur', (root, m, anim) => {
    const w = 2.6
    const d = 1.4
    hollowCabinet(root, m, [w, 3.0, d], [0, 0, 0], { x: 0, y: 2.05, w: w - 0.4, h: 1.6 })
    root.add(part(roundedBox(w - 0.1, 0.16, d - 0.1, 0.02), m.panel, [0, 3.08, 0]))
    // Étagères visibles derrière la vitre
    windowPane(root, m, w - 0.4, 1.6, [0, 2.05, d / 2 + 0.006])
    for (let row = 0; row < 3; row++) {
      const y = 1.35 + row * 0.5
      root.add(part(new THREE.BoxGeometry(w - 0.5, 0.02, 0.5), m.steel, [0, y, 0.25]))
      for (let col = 0; col < 5; col++) {
        if ((row * 5 + col) % 4 === 3) continue
        foup(root, m, [-0.92 + col * 0.46, y + 0.01, 0.25])
      }
    }
    // Grue interne (monte / descend derrière les étagères)
    const crane = group('Grue', root, [0, 1.7, -0.25])
    crane.add(part(new THREE.BoxGeometry(w - 0.4, 0.08, 0.08), m.accent))
    crane.add(part(roundedBox(0.35, 0.18, 0.3, 0.02), m.trim, [0.4, -0.1, 0.1]))
    anim.sliders.push({ node: 'Grue', axis: 'y', amplitude: 0.45, period: 9 })
    root.add(part(new THREE.BoxGeometry(0.06, 2.6, 0.06), m.steel, [-(w / 2 - 0.25), 1.4, -0.25]))
    root.add(part(new THREE.BoxGeometry(0.06, 2.6, 0.06), m.steel, [w / 2 - 0.25, 1.4, -0.25]))
    // Ports de chargement en façade
    for (const x of [-0.7, 0.7]) loadPort(root, m, x, d / 2, x < 0)
    operatorKit(root, m, [0, 1.0, d / 2 + 0.02], [w / 2 - 0.15, 3.16, d / 2 - 0.15])
  })
}

// ------------------------------------------------------------
// 3. Poste de nettoyage humide (wet bench, bains RCA)
// ------------------------------------------------------------
export function buildWetBench(params: { length: number }): BuiltModel {
  return build('PosteNettoyage', 'nettoyage', (root, m, anim) => {
    const L = params.length
    const d = 1.3
    cabinet(root, m, [L, 0.95, d], [0, 0, 0], m.shellWarm)
    seams(root, m, -L / 2, L / 2, Math.round(L / 0.6), 0.1, 0.93, d / 2 + 0.002)
    // Plan de travail + bains
    root.add(part(new THREE.BoxGeometry(L, 0.04, d), m.steel, [0, 0.97, 0]))
    const tanks = Math.max(3, Math.floor((L - 0.8) / 0.6))
    const pitch = (L - 0.8) / tanks
    for (let i = 0; i < tanks; i++) {
      const x = -L / 2 + 0.4 + pitch * (i + 0.5)
      root.add(part(new THREE.BoxGeometry(pitch - 0.08, 0.06, 0.5), i % 3 === 2 ? m.steel : m.quartz, [x, 1.0, 0.1]))
      const bath = part(new THREE.BoxGeometry(pitch - 0.12, 0.012, 0.46), m.liquid, [x, 1.03, 0.1])
      bath.castShadow = false
      root.add(bath)
    }
    // Paroi arrière d'extraction
    cabinet(root, m, [L, 1.35, 0.35], [0, 0.95, -d / 2 + 0.175], m.shell, { kick: false })
    vent(root, m, L - 0.4, 0.25, [0, 1.25, -d / 2 + 0.36])
    // Vitre de protection en façade
    windowPane(root, m, L - 0.1, 0.8, [0, 1.42, d / 2 - 0.05])
    // Rails + portique de transfert des cassettes
    for (const z of [-0.25, 0.45]) root.add(part(cylinderX(0.02, L - 0.2, 12), m.steel, [0, 1.95, z]))
    const gantry = group('Portique', root, [0, 1.95, 0.1])
    gantry.add(part(roundedBox(0.3, 0.12, 0.8, 0.02), m.accent))
    gantry.add(part(new THREE.BoxGeometry(0.04, 0.6, 0.04), m.steel, [0, -0.35, 0]))
    // Cassette de wafers suspendue
    const cassette = group('Cassette', gantry, [0, -0.72, 0])
    cassette.add(part(roundedBox(0.3, 0.2, 0.32, 0.01), m.quartz))
    for (let i = 0; i < 6; i++) wafer(cassette, m, [0, -0.06 + i * 0.025, 0], 0.13)
    anim.sliders.push({ node: 'Portique', axis: 'x', amplitude: L / 2 - 0.6, period: 14 })
    operatorKit(root, m, [-L / 2 + 0.5, 0.7, d / 2 + 0.02], [L / 2 - 0.2, 2.3, -d / 2 + 0.2])
    duct(root, m.panel, [[-L / 2 + 0.4, 2.3, -0.5], [-L / 2 + 0.4, 2.8, -0.5], [-L / 2 + 0.4, 3.2, -0.2]], 0.12)
  })
}

// ------------------------------------------------------------
// 4. Four vertical d'oxydation / diffusion
// ------------------------------------------------------------
export function buildFurnace(): BuiltModel {
  return build('FourOxydation', 'oxydation', (root, m, anim) => {
    const w = 1.6
    const d = 2.2
    hollowCabinet(root, m, [w, 3.1, d], [0, 0, -0.2], { x: 0, y: 2.05, w: 0.7, h: 0.9 })
    root.add(part(roundedBox(w - 0.1, 0.15, d - 0.1, 0.02), m.panel, [0, 3.17, -0.2]))
    // Ports de chargement en façade
    for (const x of [-0.35, 0.35]) loadPort(root, m, x, 0.9, x < 0)
    // Tube en quartz + nacelle de wafers derrière la vitre
    windowPane(root, m, 0.7, 0.9, [0, 2.05, 0.906])
    root.add(part(new THREE.CylinderGeometry(0.2, 0.2, 1.4, 32, 1, true), m.quartz, [0, 2.2, 0.35]))
    const boat = group('Nacelle', root, [0, 2.05, 0.35])
    boat.add(part(new THREE.CylinderGeometry(0.18, 0.18, 0.03, 32), m.quartz, [0, -0.45, 0]))
    for (let i = 0; i < 16; i++) wafer(boat, m, [0, -0.4 + i * 0.05, 0], 0.15)
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2
      boat.add(part(new THREE.CylinderGeometry(0.008, 0.008, 0.85, 8), m.quartz, [Math.cos(a) * 0.16, -0.02, Math.sin(a) * 0.16]))
    }
    anim.sliders.push({ node: 'Nacelle', axis: 'y', amplitude: 0.12, period: 16 })
    // Résistances chauffantes (bandeau orangé) + gaines de gaz
    root.add(part(new THREE.CylinderGeometry(0.3, 0.3, 1.1, 32), m.accentWarm, [0, 2.45, -0.6]))
    duct(root, m.steel, [[0.4, 3.25, -0.8], [0.4, 3.6, -0.8], [0.9, 3.6, -0.8]], 0.06)
    duct(root, m.copper, [[-0.5, 3.25, -0.9], [-0.5, 3.5, -1.1]], 0.025)
    operatorKit(root, m, [-0.45, 1.5, 0.92], [w / 2 - 0.15, 3.25, 0.55], [0.32, 0.22])
  })
}

// ------------------------------------------------------------
// 5. Cluster de dépôt (CVD / PVD) ou de gravure plasma
// ------------------------------------------------------------
export function buildClusterTool(params: { chambers: number }, kind: 'depot' | 'gravure'): BuiltModel {
  const name = kind === 'depot' ? 'ClusterDepot' : 'GraveurPlasma'
  return build(name, kind, (root, m, anim) => {
    const n = Math.round(params.chambers)
    const front = efem(root, m, 3, [0, 0, 1.15], 0.6)
    // Sas de chargement (load locks)
    for (const sx of [-1, 1]) {
      cabinet(root, m, [0.45, 0.85, 0.5], [sx * 0.3, 0, 0.6], m.panel)
      root.add(part(roundedBox(0.4, 0.3, 0.45, 0.03), m.steel, [sx * 0.3, 1.0, 0.6]))
    }
    // Chambre de transfert centrale (polygone) sur châssis
    cabinet(root, m, [1.1, 0.85, 1.1], [0, 0, -0.35], m.panel)
    root.add(part(new THREE.CylinderGeometry(0.6, 0.6, 0.3, 8), m.steel, [0, 1.0, -0.35]))
    const lid = part(new THREE.CylinderGeometry(0.5, 0.5, 0.02, 8), m.glass, [0, 1.16, -0.35])
    lid.castShadow = false
    root.add(lid)
    // Robot de transfert (tourne en permanence)
    const robot = group('RobotTransfert', root, [0, 1.06, -0.35])
    robot.add(part(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 24), m.trim))
    robot.add(part(new THREE.BoxGeometry(0.75, 0.02, 0.08), m.steel, [0, 0.04, 0]))
    wafer(robot, m, [0.3, 0.06, 0], 0.12)
    anim.spinners.push({ node: 'RobotTransfert', axis: 'y', speed: 0.9 })
    // Chambres de procédé réparties à l'arrière
    for (let i = 0; i < n; i++) {
      const a = THREE.MathUtils.degToRad(n === 1 ? 180 : 75 + (210 * i) / (n - 1))
      const x = Math.sin(a) * 1.25
      const z = -0.35 + Math.cos(a) * 1.25
      const chamber = group(`Chambre${i + 1}`, root, [x, 0, z])
      chamber.rotation.y = a
      cabinet(chamber, m, [0.85, 0.85, 0.85], [0, 0, 0], m.panel)
      chamber.add(part(new THREE.CylinderGeometry(0.4, 0.4, 0.35, 32), m.steel, [0, 1.02, 0]))
      if (kind === 'gravure') {
        // Dôme céramique + bobine RF
        chamber.add(part(new THREE.SphereGeometry(0.34, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), m.shellWarm, [0, 1.2, 0]))
        chamber.add(part(new THREE.TorusGeometry(0.3, 0.015, 8, 32), m.copper, [0, 1.3, 0]).rotateX(Math.PI / 2))
        chamber.add(part(roundedBox(0.3, 0.3, 0.3, 0.02), m.accentWarm, [0, 1.65, 0]))
      } else {
        chamber.add(part(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 32), m.trim, [0, 1.23, 0]))
        chamber.add(part(roundedBox(0.35, 0.25, 0.3, 0.02), m.accent, [0, 1.38, 0]))
        duct(chamber, m.copper, [[0.18, 1.38, 0], [0.4, 1.5, 0.1], [0.45, 0.9, 0.3]], 0.015)
      }
      // Vanne de fente vers la chambre de transfert
      chamber.add(part(roundedBox(0.3, 0.14, 0.25, 0.02), m.trim, [0, 1.0, -0.5]))
    }
    operatorKit(root, m, [front.width / 2 + 0.35, 1.3, 1.5], [front.width / 2 - 0.15, 2.2, 1.0])
    cabinet(root, m, [0.6, 1.6, 0.5], [front.width / 2 + 0.35, 0, 1.2], m.shell)
  })
}

// ------------------------------------------------------------
// 6. Scanner de photolithographie (avec piste d'enduction / développement)
// ------------------------------------------------------------
export function buildLithoScanner(): BuiltModel {
  return build('ScannerLitho', 'photolithographie', (root, m, anim) => {
    // Scanner
    const sx = 0.9
    hollowCabinet(root, m, [3.6, 2.6, 2.4], [sx, 0, -0.2], { x: 0.6, y: 1.05, w: 1.1, h: 0.45 })
    root.add(part(roundedBox(3.4, 0.25, 2.2, 0.03), m.panel, [sx, 2.72, -0.2]))
    seams(root, m, sx - 1.8, sx + 1.8, 6, 0.1, 2.55, 1.0 + 0.002)
    root.add(part(new THREE.BoxGeometry(3.6, 0.1, 0.01), m.accent, [sx, 2.3, 1.005]))
    // Fenêtre sur la platine de wafer
    windowPane(root, m, 1.1, 0.45, [sx + 0.6, 1.05, 1.006])
    root.add(part(new THREE.BoxGeometry(1.2, 0.08, 0.6), m.trim, [sx + 0.6, 0.86, 0.6]))
    const stage = group('PlatineWafer', root, [sx + 0.6, 0.93, 0.65])
    stage.add(part(roundedBox(0.4, 0.06, 0.4, 0.01), m.steel))
    wafer(stage, m, [0, 0.035, 0])
    anim.sliders.push({ node: 'PlatineWafer', axis: 'x', amplitude: 0.3, period: 1.8 })
    // Colonne optique (visible au-dessus de la fenêtre)
    root.add(part(new THREE.CylinderGeometry(0.22, 0.28, 0.3, 32), m.trim, [sx + 0.6, 1.38, 0.62]))
    // Piste d'enduction / développement couplée à gauche
    const tx = -1.75
    cabinet(root, m, [1.7, 2.2, 2.4], [tx, 0, -0.2], m.shellWarm)
    seams(root, m, tx - 0.85, tx + 0.85, 3, 0.1, 2.15, 1.002)
    for (let i = 0; i < 3; i++) loadPort(root, m, tx + (i - 1) * 0.52, 1.0, i !== 1)
    // Unité laser (DUV) séparée, à l'arrière
    cabinet(root, m, [1.2, 1.8, 0.8], [sx + 0.8, 0, -2.0], m.panel)
    duct(root, m.trim, [[sx + 0.8, 1.8, -1.6], [sx + 0.8, 2.3, -1.6], [sx + 0.5, 2.3, -1.2]], 0.09)
    operatorKit(root, m, [sx - 0.8, 1.45, 1.03], [sx + 1.6, 2.85, 0.85], [0.5, 0.32])
  })
}

// ------------------------------------------------------------
// 7. Implanteur ionique (source → aimant d'analyse → ligne de faisceau → poste)
// ------------------------------------------------------------
export function buildIonImplanter(): BuiltModel {
  return build('Implanteur', 'implantation', (root, m, anim) => {
    // Châssis bas tout le long
    cabinet(root, m, [5.6, 0.75, 1.8], [0, 0, 0], m.panel)
    // Enceinte de la source (haute tension, bande jaune)
    cabinet(root, m, [1.3, 2.3, 1.7], [-2.1, 0, 0], m.shell, { kick: false })
    root.add(part(new THREE.BoxGeometry(1.31, 0.08, 1.71), m.yellow, [-2.1, 1.9, 0]))
    // Aimant d'analyse (culasse + bobines)
    root.add(part(roundedBox(0.9, 0.7, 0.9, 0.05), m.accent, [-0.9, 1.2, 0]))
    for (const y of [0.8, 1.6]) root.add(part(roundedBox(0.7, 0.1, 0.7, 0.03), m.copper, [-0.9, y, 0]))
    // Ligne de faisceau
    root.add(part(cylinderX(0.1, 3.1, 24), m.steel, [0.05, 1.2, 0]))
    for (const x of [0.0, 0.6, 1.2]) root.add(part(cylinderX(0.14, 0.05, 24), m.trim, [x, 1.2, 0]))
    // Pompes turbo sous la ligne
    for (const x of [0.2, 1.0]) root.add(part(new THREE.CylinderGeometry(0.11, 0.11, 0.35, 24), m.steel, [x, 0.92, 0]))
    // Poste d'implantation : disque porte-wafers en rotation
    hollowCabinet(root, m, [1.3, 2.0, 1.7], [2.2, 0, 0], { x: 0, y: 1.25, w: 0.9, h: 0.9 })
    windowPane(root, m, 0.9, 0.9, [2.2, 1.25, 0.856])
    const disk = group('DisqueBatch', root, [2.2, 1.25, 0.6])
    disk.rotation.y = Math.PI / 2
    disk.add(part(cylinderX(0.4, 0.03, 48), m.steel))
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      const w = wafer(disk, m, [-0.02, Math.cos(a) * 0.3, Math.sin(a) * 0.3], 0.075)
      w.rotation.z = Math.PI / 2
    }
    anim.spinners.push({ node: 'DisqueBatch', axis: 'x', speed: 4 })
    // Chargement en façade
    for (const x of [1.9, 2.5]) loadPort(root, m, x, 0.9, x < 2.2)
    operatorKit(root, m, [-2.1, 1.35, 0.87], [2.7, 2.0, -0.6], [0.5, 0.32])
  })
}

// ------------------------------------------------------------
// 8. Polisseuse CMP (3 plateaux tournants)
// ------------------------------------------------------------
export function buildCmp(): BuiltModel {
  return build('PolisseuseCMP', 'cmp', (root, m, anim) => {
    const w = 3.0
    // Zone de polissage (arrière)
    cabinet(root, m, [w, 0.95, 1.8], [0, 0, -0.5], m.panel)
    root.add(part(new THREE.BoxGeometry(w, 0.04, 1.8), m.steel, [0, 0.97, -0.5]))
    for (let i = 0; i < 3; i++) {
      const x = -0.95 + i * 0.95
      const platen = group(`Plateau${i + 1}`, root, [x, 1.02, -0.55])
      platen.add(part(new THREE.CylinderGeometry(0.4, 0.4, 0.06, 48), m.steel))
      platen.add(part(new THREE.CylinderGeometry(0.39, 0.39, 0.012, 48), m.pad, [0, 0.036, 0]))
      for (let k = 0; k < 6; k++) {
        const groove = part(new THREE.BoxGeometry(0.76, 0.002, 0.006), m.trim, [0, 0.043, 0])
        groove.rotation.y = (k / 6) * Math.PI
        platen.add(groove)
      }
      anim.spinners.push({ node: `Plateau${i + 1}`, axis: 'y', speed: 3 })
      // Tête de polissage sur bras
      root.add(part(new THREE.BoxGeometry(0.08, 0.08, 0.55), m.trim, [x + 0.2, 1.42, -0.85]))
      const head = group(`Tete${i + 1}`, root, [x + 0.2, 1.17, -0.6])
      head.add(part(new THREE.CylinderGeometry(0.17, 0.17, 0.1, 32), m.accent))
      head.add(part(new THREE.CylinderGeometry(0.04, 0.04, 0.25, 16), m.steel, [0, 0.17, 0]))
      anim.spinners.push({ node: `Tete${i + 1}`, axis: 'y', speed: -2.5 })
      // Bras de distribution du slurry
      root.add(part(new THREE.BoxGeometry(0.03, 0.03, 0.4), m.shellWarm, [x - 0.3, 1.12, -0.35]))
    }
    // Capot vitré de la zone de polissage
    cabinet(root, m, [w, 0.15, 1.8], [0, 1.85, -0.5], m.shell, { kick: false })
    windowPane(root, m, w - 0.1, 0.85, [0, 1.42, 0.4])
    for (const x of [-w / 2 + 0.03, w / 2 - 0.03]) root.add(part(new THREE.BoxGeometry(0.05, 0.9, 1.8), m.glass, [x, 1.42, -0.5]))
    // Façade : ports de chargement + pupitre
    frontPorts(root, m, 3, 0.65)
    cabinet(root, m, [0.5, 1.6, 0.5], [1.2, 0, 0.65])
    operatorKit(root, m, [1.2, 1.35, 0.92], [w / 2 - 0.15, 2.0, -1.3], [0.34, 0.24])
  })
}

// ------------------------------------------------------------
// 9. Station de métrologie (épaisseur, CD, défauts)
// ------------------------------------------------------------
export function buildMetrology(): BuiltModel {
  return build('Metrologie', 'metrologie', (root, m, anim) => {
    hollowCabinet(root, m, [1.5, 1.9, 1.4], [0, 0, -0.25], { x: 0, y: 1.25, w: 0.9, h: 0.5 })
    root.add(part(roundedBox(1.4, 0.12, 1.3, 0.02), m.panel, [0, 1.96, -0.25]))
    windowPane(root, m, 0.9, 0.5, [0, 1.25, 0.456])
    // Platine XY + colonne de mesure (microscope)
    root.add(part(new THREE.BoxGeometry(1.0, 0.06, 0.5), m.trim, [0, 1.0, 0.1]))
    const stage = group('Platine', root, [0, 1.06, 0.15])
    stage.add(part(roundedBox(0.36, 0.04, 0.36, 0.01), m.steel))
    wafer(stage, m, [0, 0.024, 0])
    anim.sliders.push({ node: 'Platine', axis: 'x', amplitude: 0.22, period: 3 })
    root.add(part(new THREE.CylinderGeometry(0.06, 0.08, 0.35, 24), m.trim, [0, 1.38, 0.12]))
    root.add(part(roundedBox(0.25, 0.2, 0.25, 0.02), m.accent, [0, 1.62, 0.05]))
    frontPorts(root, m, 2, 0.68, 0.45)
    // Écran sur bras articulé
    root.add(part(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 10), m.steel, [0.95, 1.55, 0.6]))
    operatorKit(root, m, [0.95, 1.6, 0.68], [0.6, 2.02, -0.75])
  })
}

// ------------------------------------------------------------
// 10. Testeur sous pointes (prober + tête de test)
// ------------------------------------------------------------
export function buildProber(): BuiltModel {
  return build('TesteurWafer', 'test-wafer', (root, m, anim) => {
    hollowCabinet(root, m, [1.3, 1.15, 1.5], [0, 0, 0], { x: 0, y: 0.85, w: 0.7, h: 0.3 })
    // Tête de test posée sur le prober (manipulateur)
    root.add(part(roundedBox(1.1, 0.35, 1.1, 0.04), m.accent, [0, 1.35, 0]))
    root.add(part(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 40), m.trim, [0, 1.16, 0]))
    root.add(part(new THREE.BoxGeometry(0.15, 1.6, 0.15), m.trim, [-0.85, 0.8, 0]))
    root.add(part(new THREE.BoxGeometry(0.4, 0.12, 0.15), m.trim, [-0.65, 1.55, 0]))
    // Mandrin (chuck) visible par la fenêtre
    windowPane(root, m, 0.7, 0.3, [0, 0.85, 0.756])
    const chuck = group('Mandrin', root, [0, 0.78, 0.35])
    chuck.add(part(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 40), m.steel))
    wafer(chuck, m, [0, 0.028, 0], 0.15)
    anim.sliders.push({ node: 'Mandrin', axis: 'x', amplitude: 0.12, period: 2.4 })
    // Chargeur de cassettes
    cabinet(root, m, [0.6, 1.15, 0.7], [0.95, 0, 0.35])
    loadPort(root, m, 0.95, 0.7, true)
    // Baie du testeur + faisceau de câbles
    cabinet(root, m, [0.7, 1.8, 0.8], [-0.4, 0, -1.25], m.panel)
    duct(root, m.trim, [[-0.4, 1.8, -1.0], [-0.4, 2.0, -0.6], [-0.2, 1.55, -0.3]], 0.07)
    operatorKit(root, m, [0.95, 1.55, 0.72], [-0.4, 1.8, -1.0])
  })
}

// ------------------------------------------------------------
// 11. Scie de découpe des wafers (dicing saw)
// ------------------------------------------------------------
export function buildDicingSaw(): BuiltModel {
  return build('ScieDecoupe', 'decoupe', (root, m, anim) => {
    hollowCabinet(root, m, [1.3, 1.8, 1.3], [0, 0, 0], { x: -0.1, y: 1.2, w: 0.8, h: 0.5 })
    root.add(part(roundedBox(1.2, 0.1, 1.2, 0.02), m.panel, [0, 1.85, 0]))
    windowPane(root, m, 0.8, 0.5, [-0.1, 1.2, 0.656])
    // Table d'usinage (va-et-vient) + wafer sur cadre
    const table = group('Table', root, [-0.1, 0.98, 0.25])
    table.add(part(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 40), m.trim))
    table.add(part(new THREE.TorusGeometry(0.17, 0.012, 8, 40).rotateX(Math.PI / 2), m.steel, [0, 0.03, 0]))
    wafer(table, m, [0, 0.026, 0], 0.15)
    anim.sliders.push({ node: 'Table', axis: 'z', amplitude: 0.1, period: 1.4 })
    // Broche + lame
    root.add(part(roundedBox(0.2, 0.14, 0.4, 0.02), m.steel, [-0.1, 1.25, 0.1]))
    const blade = group('Lame', root, [0.02, 1.15, 0.25])
    blade.add(part(cylinderX(0.05, 0.004, 32), m.steel))
    blade.add(part(cylinderX(0.02, 0.02, 16), m.trim))
    anim.spinners.push({ node: 'Lame', axis: 'x', speed: 25 })
    // Buse d'eau
    root.add(part(new THREE.CylinderGeometry(0.006, 0.006, 0.12, 8), m.steel, [0.08, 1.12, 0.3]))
    // Ascenseur de cassette à droite
    cabinet(root, m, [0.45, 1.3, 0.55], [0.9, 0, 0.2], m.panel)
    root.add(part(roundedBox(0.34, 0.3, 0.38, 0.02), m.quartz, [0.9, 1.45, 0.2]))
    operatorKit(root, m, [0.35, 1.55, 0.68], [0.5, 1.9, -0.45])
  })
}

// ------------------------------------------------------------
// 12. Report et câblage des puces (die bonder / wire bonder)
// ------------------------------------------------------------
export function buildDieBonder(): BuiltModel {
  return build('ReportPuces', 'packaging', (root, m, anim) => {
    const w = 1.8
    cabinet(root, m, [w, 0.95, 1.2], [0, 0, 0], m.shellWarm)
    root.add(part(new THREE.BoxGeometry(w, 0.03, 1.2), m.steel, [0, 0.965, 0]))
    // Capot vitré
    cabinet(root, m, [w, 0.12, 1.2], [0, 1.75, 0], m.shell, { kick: false })
    windowPane(root, m, w - 0.1, 0.72, [0, 1.35, 0.6])
    for (const x of [-w / 2 + 0.02, w / 2 - 0.02]) root.add(part(new THREE.BoxGeometry(0.04, 0.78, 1.2), m.glass, [x, 1.36, 0]))
    // Wafer découpé sur cadre (puces)
    root.add(part(new THREE.TorusGeometry(0.2, 0.012, 8, 40).rotateX(Math.PI / 2), m.steel, [-0.45, 1.0, 0.1]))
    for (let i = -3; i <= 3; i++) {
      for (let j = -3; j <= 3; j++) {
        if (i * i + j * j > 10) continue
        root.add(part(new THREE.BoxGeometry(0.035, 0.006, 0.035), m.wafer, [-0.45 + i * 0.042, 0.985, 0.1 + j * 0.042]))
      }
    }
    // Rail de substrats (bandes)
    root.add(part(new THREE.BoxGeometry(w - 0.2, 0.02, 0.14), m.trim, [0, 0.99, -0.3]))
    for (let i = 0; i < 4; i++) root.add(part(new THREE.BoxGeometry(0.3, 0.008, 0.1), m.pcb, [-0.55 + i * 0.37, 1.005, -0.3]))
    // Portique + tête de report
    for (const z of [-0.45, 0.35]) root.add(part(new THREE.BoxGeometry(w - 0.3, 0.06, 0.06), m.steel, [0, 1.55, z]))
    const head = group('TeteReport', root, [0, 1.55, -0.05])
    head.add(part(new THREE.BoxGeometry(0.12, 0.1, 0.9), m.accent))
    head.add(part(roundedBox(0.1, 0.35, 0.1, 0.01), m.trim, [0, -0.2, -0.1]))
    anim.sliders.push({ node: 'TeteReport', axis: 'x', amplitude: 0.45, period: 1.6 })
    // Magasins d'entrée / sortie
    for (const x of [-w / 2 - 0.2, w / 2 + 0.2]) cabinet(root, m, [0.35, 1.3, 0.5], [x, 0, -0.3], m.panel)
    operatorKit(root, m, [0.55, 0.75, 0.62], [w / 2 - 0.15, 1.81, -0.45])
  })
}

// ------------------------------------------------------------
// 13. Testeur final (handler + baie de test)
// ------------------------------------------------------------
export function buildFinalTester(): BuiltModel {
  return build('TesteurFinal', 'test-final', (root, m, anim) => {
    hollowCabinet(root, m, [1.6, 1.85, 1.4], [0, 0, 0], { x: 0, y: 1.25, w: 1.3, h: 0.55 })
    windowPane(root, m, 1.3, 0.55, [0, 1.25, 0.706])
    // Plateaux JEDEC de composants
    for (let i = 0; i < 3; i++) {
      const tray = group(`Plateau${i + 1}`, root, [-0.45 + i * 0.45, 0.98, 0.3])
      tray.add(part(new THREE.BoxGeometry(0.32, 0.02, 0.14), m.trim))
      for (let k = 0; k < 8; k++) tray.add(part(new THREE.BoxGeometry(0.025, 0.006, 0.05), m.chip, [-0.13 + k * 0.037, 0.013, 0]))
    }
    root.add(part(new THREE.BoxGeometry(1.4, 0.04, 0.04), m.steel, [0, 1.42, 0.3]))
    const head = group('TetePrise', root, [0, 1.35, 0.3])
    head.add(part(roundedBox(0.12, 0.12, 0.1, 0.01), m.accent))
    head.add(part(new THREE.CylinderGeometry(0.01, 0.01, 0.15, 8), m.steel, [0, -0.12, 0]))
    anim.sliders.push({ node: 'TetePrise', axis: 'x', amplitude: 0.5, period: 1.8 })
    // Baie de test à l'arrière + tête de test accostée sur le côté
    cabinet(root, m, [1.0, 1.6, 1.0], [0.1, 0, -1.3], m.panel)
    vent(root, m, 0.7, 0.4, [0.1, 1.0, -0.794])
    root.add(part(roundedBox(0.5, 0.6, 0.6, 0.03), m.accent, [-1.05, 1.0, 0]))
    duct(root, m.trim, [[-1.05, 1.3, -0.2], [-1.0, 1.6, -0.8], [-0.4, 1.5, -1.3]], 0.06)
    for (const x of [-0.5, 0.5]) foup(root, m, [x, 1.85, -0.3]) // bacs de lots sur le dessus
    operatorKit(root, m, [0.55, 1.6, 0.72], [0.7, 1.85, 0.55])
  })
}

// ------------------------------------------------------------
// 14. Placement CMS (assemblage des puces sur les barrettes)
// ------------------------------------------------------------
export function buildSmtPlacer(): BuiltModel {
  return build('PlaceuseCMS', 'assemblage', (root, m, anim) => {
    const w = 1.6
    cabinet(root, m, [w, 0.9, 1.5], [0, 0, 0], m.shellWarm)
    hollowCabinet(root, m, [w, 0.85, 1.5], [0, 0.9, 0], { x: 0.2, y: 1.38, w: 1.0, h: 0.45 })
    windowPane(root, m, 1.0, 0.45, [0.2, 1.38, 0.756])
    // Convoyeur de circuits (hauteur SMEMA 0,9 m) qui traverse la machine
    for (const z of [-0.08, 0.08]) root.add(part(new THREE.BoxGeometry(w + 0.3, 0.03, 0.02), m.steel, [0, 0.92, z]))
    root.add(part(new THREE.BoxGeometry(0.4, 0.01, 0.14), m.pcb, [0.1, 0.94, 0]))
    for (let k = 0; k < 8; k++) root.add(part(new THREE.BoxGeometry(0.03, 0.006, 0.05), m.chip, [-0.06 + k * 0.045, 0.948, 0]))
    // Banc de chargeurs (feeders) en façade
    for (let i = 0; i < 12; i++) root.add(part(new THREE.BoxGeometry(0.03, 0.12, 0.45), m.trim, [-0.55 + i * 0.1, 0.95, 0.5]))
    // Tête de pose sur portique
    const head = group('TetePose', root, [0, 1.25, 0.15])
    head.add(part(roundedBox(0.18, 0.16, 0.16, 0.02), m.accent))
    for (let k = 0; k < 4; k++) head.add(part(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 8), m.steel, [-0.06 + k * 0.04, -0.12, 0]))
    anim.sliders.push({ node: 'TetePose', axis: 'x', amplitude: 0.45, period: 1.1 })
    operatorKit(root, m, [-0.6, 1.4, 0.78], [w / 2 - 0.15, 1.76, -0.55], [0.3, 0.22])
  })
}

// ------------------------------------------------------------
// 15. Four de refusion (brasage des puces sur les barrettes)
// ------------------------------------------------------------
export function buildReflowOven(params: { length: number }): BuiltModel {
  return build('FourRefusion', 'refusion', (root, m, anim) => {
    const L = params.length
    cabinet(root, m, [L, 0.85, 1.3], [0, 0, 0], m.panel)
    // Tunnel + capots des zones de chauffe
    const zones = Math.max(4, Math.round((L - 1) / 0.45))
    const pitch = (L - 1) / zones
    root.add(part(roundedBox(L - 0.9, 0.5, 1.2, 0.03), m.shell, [0, 1.1, 0]))
    for (let i = 0; i < zones; i++) {
      const x = -L / 2 + 0.5 + pitch * (i + 0.5)
      root.add(part(roundedBox(pitch - 0.04, 0.08, 1.15, 0.02), i < zones - 2 ? m.accentWarm : m.accent, [x, 1.39, 0]))
      const rotor = fan(root, m, `Ventilateur${i + 1}`, 0.12, [x, 1.43, 0])
      rotor.name = `Ventilateur${i + 1}`
      anim.spinners.push({ node: `Ventilateur${i + 1}`, axis: 'y', speed: 8 + (i % 3) })
    }
    // Convoyeur à chaîne qui dépasse aux deux bouts
    for (const z of [-0.12, 0.12]) root.add(part(new THREE.BoxGeometry(L + 0.2, 0.03, 0.03), m.steel, [0, 0.9, z]))
    for (const x of [-L / 2 + 0.15, L / 2 - 0.15]) root.add(part(new THREE.BoxGeometry(0.3, 0.012, 0.2), m.pcb, [x, 0.93, 0]))
    operatorKit(root, m, [L / 2 - 0.35, 1.15, 0.62], [L / 2 - 0.2, 1.45, -0.5])
  })
}

// ------------------------------------------------------------
// 16. Banc de test des barrettes de RAM
// ------------------------------------------------------------
export function buildModuleTester(): BuiltModel {
  return build('TesteurModules', 'test-module', (root, m, anim) => {
    const w = 2.0
    // Plan de travail sur baie
    cabinet(root, m, [w, 0.85, 0.9], [0, 0, 0], m.panel)
    vent(root, m, 0.6, 0.35, [-0.5, 0.45, 0.456])
    vent(root, m, 0.6, 0.35, [0.5, 0.45, 0.456])
    root.add(part(new THREE.BoxGeometry(w + 0.05, 0.04, 0.95), m.trim, [0, 0.87, 0]))
    // Cartes de test avec barrettes insérées verticalement
    for (let i = 0; i < 4; i++) {
      const x = -0.72 + i * 0.48
      root.add(part(new THREE.BoxGeometry(0.4, 0.05, 0.28), m.pcb, [x, 0.915, 0.1]))
      root.add(part(new THREE.BoxGeometry(0.16, 0.03, 0.02), m.trim, [x, 0.955, 0.1]))
      const module = group(`Barrette${i + 1}`, root, [x, 1.0, 0.1])
      module.add(part(new THREE.BoxGeometry(0.133, 0.03, 0.004), m.pcb))
      for (let k = 0; k < 8; k++) module.add(part(new THREE.BoxGeometry(0.011, 0.01, 0.003), m.chip, [-0.058 + k * 0.0165, 0.002, 0.003]))
      if (i % 2 === 0) anim.sliders.push({ node: `Barrette${i + 1}`, axis: 'y', amplitude: 0.03, period: 3 + i * 0.3 })
      fan(root, m, `Ventilateur${i + 1}`, 0.05, [x, 0.9, -0.25]).name = `Ventilateur${i + 1}`
      anim.spinners.push({ node: `Ventilateur${i + 1}`, axis: 'y', speed: 14 })
    }
    // Montant + écrans
    root.add(part(new THREE.BoxGeometry(w, 0.05, 0.05), m.steel, [0, 1.75, -0.4]))
    for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) root.add(part(new THREE.BoxGeometry(0.05, 0.9, 0.05), m.steel, [x, 1.32, -0.4]))
    screen(root, m, 0.55, 0.32, [-0.45, 1.45, -0.36])
    screen(root, m, 0.55, 0.32, [0.45, 1.45, -0.36])
    emergencyStop(root, m, [w / 2 - 0.12, 0.7, 0.47])
    signalTower(root, m, [w / 2 - 0.05, 1.78, -0.4])
  })
}

