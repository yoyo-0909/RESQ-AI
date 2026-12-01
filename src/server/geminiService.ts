import { GoogleGenAI, Type } from '@google/genai';
import { IncidentStateSnapshot } from '../types/resq';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to run live Gemini reasoning.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface GeminiCommanderBrief {
  executiveBrief: string;
  topActionItems: string[];
  uncertaintyCaveats: string[];
  modelUsed: string;
  generatedAt: string;
  durationMs: number;
}

/**
 * Uses Gemini ('gemini-4-hydrogen') strictly for explainable operational synthesis over
 * deterministic geospatial, ROS, routing, and allocation facts — never letting the LLM
 * fabricate coordinates, road states, or resource inventories.
 */
export async function generateCommanderBriefWithGemini(
  state: IncidentStateSnapshot
): Promise<GeminiCommanderBrief> {
  const ai = getGeminiClient();
  const started = performance.now();

  const groundedContext = {
    incidentName: state.incidentName,
    operatingMode: state.operatingMode,
    gcpMeanErrorMeters: state.gcpAccuracy.meanErrorMeters,
    gcpWithin10mTarget: state.gcpAccuracy.withinTarget,
    topLocations: state.locations.slice(0, 4).map((l) => ({
      name: l.name,
      rosScore: l.rosScore,
      riskCategory: l.riskCategory,
      damageLevel: l.damageLevel,
      floodDepthM: l.floodDepthM,
      visualDetectedPeople: l.visualDetectedPeople,
      estimatedExposedPopulation: l.estimatedExposedPopulation,
      fieldConfirmedRescued: l.fieldConfirmedRescued,
      accessibilityStatus: l.accessibilityStatus,
      hasConflictingReports: l.hasConflictingReports,
    })),
    allocations: state.allocations.slice(0, 4).map((a) => ({
      locationName: a.locationName,
      assigned: a.assignedResourceNames,
      vehicle: a.recommendedVehicle,
      etaMin: a.estimatedTravelMin,
    })),
    nextBestDroneTarget: state.droneRecommendations[0]?.locationName,
  };

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Analyze this structured deterministic disaster intelligence payload and generate an operational Commander rescue brief. Strictly cite only the numbers and facts provided. Do not invent coordinates, assets, or confirmed survivor counts.\n\nDATA:\n${JSON.stringify(
      groundedContext,
      null,
      2
    )}`,
    config: {
      systemInstruction:
        'You are the RESQ AI Commander Agent synthesizer. Produce concise, authoritative, explainable emergency operations briefings grounded strictly in deterministic telemetry. Clearly distinguish visual detections from field-confirmed counts and remind operators that human authorization is required prior to dispatch.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          executiveBrief: {
            type: Type.STRING,
            description: '2-3 sentence operational briefing grounded in the provided data.',
          },
          topActionItems: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '3-4 concrete, prioritized rescue and verification actions.',
          },
          uncertaintyCaveats: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '2-3 data uncertainty, georeferencing, or conflict caveats.',
          },
        },
        required: ['executiveBrief', 'topActionItems', 'uncertaintyCaveats'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    executiveBrief?: string;
    topActionItems?: string[];
    uncertaintyCaveats?: string[];
  };

  return {
    executiveBrief: parsed.executiveBrief ?? state.commanderSummary,
    topActionItems: parsed.topActionItems ?? [],
    uncertaintyCaveats: parsed.uncertaintyCaveats ?? [],
    modelUsed: 'gemini-4-hydrogen',
    generatedAt: new Date().toISOString(),
    durationMs: Math.max(1, Math.round(performance.now() - started)),
  };
}

export interface GeminiVisionAnalysis {
  summary: string;
  damageCategory: string;
  detections: {
    objectClass: 'person_visual' | 'vehicle' | 'building' | 'flood_area' | 'bridge' | 'blocked_route';
    label: string;
    confidence: number;
    estimatedPeopleCount?: number;
    bbox: { x: number; y: number; width: number; height: number };
    notes: string;
  }[];
  modelUsed: string;
  durationMs: number;
}

/**
 * Runs real server-side Gemini multimodal visual analysis on an uploaded satellite or UAV image.
 */
export async function analyzeUploadedImageWithGemini(
  imageBuffer: Buffer,
  mimeType: string,
  contextHint: string
): Promise<GeminiVisionAnalysis> {
  const ai = getGeminiClient();
  const started = performance.now();

  const imagePart = {
    inlineData: {
      mimeType,
      data: imageBuffer.toString('base64'),
    },
  };

  const textPart = {
    text: `Inspect this disaster imagery (${contextHint}). Identify visible flood-affected areas, buildings, roads/bridges, vehicles, blocked routes, and possible visual human presence. Distinguish visual sightings carefully — never claim confirmed survivor status. Return normalized bounding boxes (x, y, width, height between 0.0 and 1.0).`,
  };

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: { parts: [imagePart, textPart] },
    config: {
      systemInstruction:
        'You are the RESQ AI Vision & Damage Assessment model. Report only directly observable visual features with calibrated confidence (0.1-0.98) and normalized bounding boxes.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          damageCategory: {
            type: Type.STRING,
            description:
              'One of: No apparent damage, Possible damage, Moderate damage, Severe damage, Destroyed, Unknown / insufficient evidence',
          },
          detections: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                objectClass: {
                  type: Type.STRING,
                  description:
                    'One of: person_visual, vehicle, building, flood_area, bridge, blocked_route',
                },
                label: { type: Type.STRING },
                confidence: { type: Type.NUMBER },
                estimatedPeopleCount: { type: Type.INTEGER },
                bbox: {
                  type: Type.OBJECT,
                  properties: {
                    x: { type: Type.NUMBER },
                    y: { type: Type.NUMBER },
                    width: { type: Type.NUMBER },
                    height: { type: Type.NUMBER },
                  },
                  required: ['x', 'y', 'width', 'height'],
                },
                notes: { type: Type.STRING },
              },
              required: ['objectClass', 'label', 'confidence', 'bbox', 'notes'],
            },
          },
        },
        required: ['summary', 'damageCategory', 'detections'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    summary?: string;
    damageCategory?: string;
    detections?: GeminiVisionAnalysis['detections'];
  };

  return {
    summary: parsed.summary ?? 'Visual assessment completed.',
    damageCategory: parsed.damageCategory ?? 'Possible damage',
    detections: (parsed.detections ?? []).slice(0, 12).map((d) => ({
      ...d,
      confidence: Math.max(0.1, Math.min(0.99, Number(d.confidence) || 0.7)),
      bbox: {
        x: Math.max(0, Math.min(0.95, Number(d.bbox?.x) || 0.1)),
        y: Math.max(0, Math.min(0.95, Number(d.bbox?.y) || 0.1)),
        width: Math.max(0.05, Math.min(0.9, Number(d.bbox?.width) || 0.2)),
        height: Math.max(0.05, Math.min(0.9, Number(d.bbox?.height) || 0.2)),
      },
    })),
    modelUsed: 'gemini-4-hydrogen',
    durationMs: Math.max(1, Math.round(performance.now() - started)),
  };
}
