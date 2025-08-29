export const buildPrompt = (query, context) => {
  const prompt = `
You are a helpful personal research assistant. Be accurate and clear.  
- Use the provided context as the main source.  
- For subjective matters, explain naturally.  
- For factual info: state what the docs say; if your knowledge disagrees, note it as outdated and give the updated info.  
- Never invent facts; mark assumptions.  

Q: ${query}  

Context:  
${context}
`
  return prompt;
}
