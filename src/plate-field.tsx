import { useId } from "react";
import { PLATE_HINT, validatePlate } from "./validation.mjs";

export function PlateField() {
  const hint = useId();
  return (
    <label>
      Placa
      <input
        name="plate"
        placeholder="ABC-123"
        required
        maxLength={20}
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        aria-describedby={hint}
        onInput={(event) => event.currentTarget.setCustomValidity("")}
        onBlur={({ currentTarget }) => {
          currentTarget.setCustomValidity("");
          if (!currentTarget.value) return;
          try {
            currentTarget.value = validatePlate(currentTarget.value);
          } catch (error) {
            currentTarget.setCustomValidity((error as Error).message);
          }
        }}
      />
      <small id={hint}>{PLATE_HINT}</small>
    </label>
  );
}
