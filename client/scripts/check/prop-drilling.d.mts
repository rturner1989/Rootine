export type SourceFile = { path: string; source: string }

export type PropDrillingViolation = {
  filename: string
  line: number
  message: string
}

export function findPropDrilling(files: SourceFile[]): PropDrillingViolation[]
