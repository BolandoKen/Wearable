import { apiRequest } from "@/services/apiClient";
import type {
  ColorPreference,
  StylePreference,
  UserPreferences,
} from "@/types/wardrobe";

export interface UserPreferencesResponseDTO {
  styles: StylePreference[];
  colors: ColorPreference[];
  updated_at: string | null;
}

export async function getPreferences(
  signal?: AbortSignal
): Promise<UserPreferences> {
  const data = await apiRequest<UserPreferencesResponseDTO>(
    "/api/v1/preferences",
    {
      method: "GET",
      signal,
    }
  );
  return {
    styles: data.styles,
    colors: data.colors,
  };
}

export async function updatePreferences(
  preferences: UserPreferences,
  signal?: AbortSignal
): Promise<UserPreferences> {
  const data = await apiRequest<UserPreferencesResponseDTO>(
    "/api/v1/preferences",
    {
      method: "PUT",
      body: JSON.stringify({
        styles: preferences.styles,
        colors: preferences.colors,
      }),
      signal,
    }
  );
  return {
    styles: data.styles,
    colors: data.colors,
  };
}
