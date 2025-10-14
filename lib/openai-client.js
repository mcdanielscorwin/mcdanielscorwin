import OpenAI from 'openai';

// Fallback client configuration - will gracefully handle API unavailability
const client = new OpenAI({
  apiKey: process.env.EMERGENT_LLM_KEY || 'fallback-key',
  baseURL: 'https://api.emergent.ai/v1',
  timeout: 10000,
  maxRetries: 0
});

export default client;
