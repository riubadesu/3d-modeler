export interface Parameter {
  name: string;
  min: number;
  max: number;
  step: number;
  value: number;
  label: string;
}

export interface ModelDefinition {
  id: string;
  name: string;
  description: string;
  equation: string; // JavaScript body returning z, given x, y, params
  parameters: Parameter[];
}

export interface SliceConfig {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export interface GenerationResponse {
  equation: string;
  parameters: Omit<Parameter, 'value'>[]; // Value is set to default by logic
  explanation: string;
}