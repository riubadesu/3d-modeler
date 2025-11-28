import { GoogleGenAI, Type } from "@google/genai";
import { GenerationResponse } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const analyzeSketch = async (base64Image: string): Promise<GenerationResponse> => {
  const model = "gemini-2.5-flash";

  const prompt = `
    Analyze the provided image of a 3D shape/surface. 
    Your task is to reverse-engineer a mathematical function z = f(x, y) that would generate a similar 3D surface structure in a plotting range of roughly -5 to 5.
    
    Return the result as JSON.
    
    1. 'equation': A JavaScript-valid expression string. 
       - It allows using 'x', 'y', 'Math.*' (e.g. Math.sin, Math.sqrt, Math.abs, Math.max) and parameter names provided in the parameters list.
       - Example: "params.amplitude * Math.sin(x * params.frequency) + params.offset"
    2. 'parameters': A list of adjustable variables found in your equation.
       - Include name, min, max, step, and label.
       - Provide reasonable defaults.
    3. 'explanation': A brief 1-sentence description of the geometry.

    The grid range for x and y is usually -5 to 5. Ensure the equation produces Z values roughly between 0 and 5 for visibility.
  `;

  try {
    const response = await ai.models.generateContent({
      model: model,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: "image/png",
              data: base64Image,
            },
          },
          {
            text: prompt,
          },
        ],
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            equation: { type: Type.STRING },
            explanation: { type: Type.STRING },
            parameters: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  label: { type: Type.STRING },
                  min: { type: Type.NUMBER },
                  max: { type: Type.NUMBER },
                  step: { type: Type.NUMBER },
                },
                required: ["name", "label", "min", "max", "step"],
              },
            },
          },
          required: ["equation", "parameters", "explanation"],
        },
      },
    });

    const text = response.text;
    if (!text) throw new Error("No response from Gemini");

    return JSON.parse(text) as GenerationResponse;
  } catch (error) {
    console.error("Gemini API Error:", error);
    throw error;
  }
};
