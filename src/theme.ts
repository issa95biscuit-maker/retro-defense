/**
 * theme.ts — toutes les couleurs et tailles de l'appli. Change ici, tout suit.
 */
export const colors = {
  bg: '#0B0E1A',
  panel: '#151A2E',
  panelBorder: '#2A3358',
  text: '#E8ECFF',
  textDim: '#8A93B8',
  accent: '#3DF2C3', // robots / actions
  danger: '#FF4D6D', // aliens / baisses
  warn: '#FFC24B', // boss / données périmées
  up: '#3DF2C3',
  down: '#FF4D6D',
  button: '#3DF2C3',
  buttonText: '#0B0E1A',
  buttonDisabled: '#39405E',
  lane: '#12172A',
  laneAlt: '#161C33',
} as const

export const sizes = {
  radius: 10,
  pad: 12,
  gap: 10,
  font: { xs: 11, sm: 13, md: 15, lg: 20, xl: 28 },
  buttonHeight: 48,
} as const
