export type CommentRule = 'inside-construct' | 'ticket-reference' | 'banner' | 'unowned-todo'

export type CommentViolation = {
  filename: string
  line: number
  rule: CommentRule
  message: string
}

export function findCommentViolations(source: string, filename: string): CommentViolation[]
