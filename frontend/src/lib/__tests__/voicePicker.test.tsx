import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import VoicePicker from "../../components/admin/VoicePicker";

const voice = (name: string, voiceURI: string, extra: object = {}) => ({ name, lang: "es-ES", voiceURI, localService: true, default: false, ...extra }) as SpeechSynthesisVoice;
const voices = [voice("Mónica", "Monica"), voice("Davefx (Piper)", "piper:es_ES-davefx-medium"), voice("Colmenar (a trozos)", "piper:banco-colmenar.es", { kind: "bank" })];

describe("VoicePicker", () => {
  it("al cambiar de modo elige una voz de ese modo", () => {
    const onChange = vi.fn();
    render(<VoicePicker voices={voices} language="es" label="Castellano" value="" onChange={onChange} />);
    const mode = screen.getByLabelText("Modo de voz en Castellano");
    for (const [chosen, uri] of [["browser", "browser:"], ["piper", "piper:es_ES-davefx-medium"], ["bank", "piper:banco-colmenar.es"]]) {
      fireEvent.change(mode, { target: { value: chosen } });
      expect(onChange).toHaveBeenLastCalledWith(uri);
    }
    expect(screen.queryByLabelText("Voz en Castellano")).toBeNull();
  });

  it("sin banco en el idioma no deja elegir las locuciones a trozos", () => {
    render(<VoicePicker voices={voices} language="ca" label="Catalán" value="" onChange={() => {}} />);
    expect((screen.getByRole("option", { name: /Locuciones a trozos/ }) as HTMLOptionElement).disabled).toBe(true);
  });
});
