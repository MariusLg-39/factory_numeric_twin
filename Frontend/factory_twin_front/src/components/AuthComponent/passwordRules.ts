// Règles identiques à la politique Identity du backend (Program.cs)
export const PASSWORD_RULES: { label: string; test: (value: string) => boolean }[] = [
  { label: '12 caractères minimum', test: (v) => v.length >= 12 },
  { label: 'une majuscule', test: (v) => /[A-Z]/.test(v) },
  { label: 'une minuscule', test: (v) => /[a-z]/.test(v) },
  { label: 'un chiffre', test: (v) => /\d/.test(v) },
  { label: 'un caractère spécial', test: (v) => /[^A-Za-z0-9]/.test(v) },
]

export const PROCESS_STEPS = [
  'Silicium',
  'Wafer',
  'Nettoyage',
  'Oxydation',
  'Dépôt',
  'Photolithographie',
  'Gravure',
  'Implantation',
  'CMP',
  'Métrologie',
  'Test wafer',
  'Découpe',
  'Packaging',
  'Test final',
  'Assemblage',
  'Test module',
]
