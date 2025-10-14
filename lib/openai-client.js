import OpenAI from 'openai';

const client = new OpenAI({
  apiKey: process.env.EMERGENT_LLM_KEY,
  baseURL: 'https://api.emergent.ai/v1'
});

export default client;
