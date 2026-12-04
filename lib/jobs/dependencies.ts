import { OpenRouterResearchProvider } from "@/lib/openrouter/research";
import { generateSceneImage, locateHotspots } from "@/lib/openrouter/images";
import { BraveImageSearchProvider } from "@/lib/image-search/brave";
import { createAssetStore } from "@/lib/assets/store";
import type { GenerationDependencies } from "./run-generation";

export function createGenerationDependencies(): GenerationDependencies {
  return {
    researchProvider: new OpenRouterResearchProvider(),
    generateImage: generateSceneImage,
    locate: locateHotspots,
    imageSearch: new BraveImageSearchProvider(),
    assetStore: createAssetStore(),
    now: () => new Date(),
  };
}
