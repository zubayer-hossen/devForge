import { z } from 'zod';
import { objectId } from '../utils/validators.js';
const mcq = z.object({
  prompt: z.string().trim().min(3).max(3000), type: z.literal('MCQ'),
  options: z.array(z.object({ text: z.string().trim().min(1).max(500) })).min(2).max(6),
  correctIndex: z.number().int().min(0).max(5), points: z.number().int().min(1).max(100),
  explanation: z.string().max(1500).optional().default(''),
});
const short = z.object({
  prompt: z.string().trim().min(3).max(3000), type: z.literal('SHORT'),
  options: z.array(z.any()).optional().default([]), acceptedAnswers: z.array(z.string().trim().min(1).max(200)).min(1).max(10),
  points: z.number().int().min(1).max(100), explanation: z.string().max(1500).optional().default(''),
});
export const quizSchema = z.object({
  title: z.string().trim().min(3).max(180), description: z.string().max(3000).optional().default(''),
  instructions: z.string().max(5000).optional().default(''), category: z.string().max(80).optional().default('General'),
  durationMinutes: z.number().int().min(1).max(240).default(20), maxAttempts: z.number().int().min(1).max(10).default(1),
  points: z.number().int().min(0).max(1000).default(20), shuffleQuestions: z.boolean().default(true),
  shuffleOptions: z.boolean().default(true), showAnswers: z.boolean().default(true),
  startsAt: z.coerce.date().nullable().optional(), endsAt: z.coerce.date().nullable().optional(),
  questions: z.array(z.discriminatedUnion('type',[mcq,short])).min(1).max(100),
});
export const quizUpdateSchema = quizSchema.partial();
export const quizStatusSchema = z.object({ status: z.enum(['DRAFT','PUBLISHED','CLOSED']) });
export const quizIdParam = z.object({ id: objectId });
