import React from "react";
import HiddenLetterIcon from "../atoms/HiddenLetterIcon";
import Mechanics from "../types/Mechanics";

export type MechanicKey = keyof Mechanics;

export interface MechanicInfo {
  key: MechanicKey;
  label: string;
  cssClass: string;
  description: string;
  show: string;
  example: JSX.Element;
}

const MECHANICS_INFO: Record<MechanicKey, Omit<MechanicInfo, "key">> = {
  dark: {
    label: "LETRA OSCURA",
    cssClass: "dark",
    description:
      "UNA DE LAS LETRAS ESTARÁ TAPADA SIN PODER VERSE. CAMBIARÁ DE LETRA CADA VEZ QUE SE REORGANICEN",
    show: "DESAPARECE TRAS UN TIEMPO",
    example: (
      <div className="selectedWord">
        <span className="selectedLetter">
          A<span className="letterPoints">1</span>
        </span>
        <span className="selectedLetter">
          B<span className="letterPoints">3</span>
        </span>
        <span className="selectedLetter dark">
          L<span className="letterPoints">1</span>
        </span>
        <span className="selectedLetter">
          A<span className="letterPoints">1</span>
        </span>
      </div>
    ),
  },
  fake: {
    label: "LETRA FALSA",
    cssClass: "lost",
    description:
      "UNA DE LAS LETRAS NO PERTENECE AL CONJUNTO ORIGINAL. NO PUEDE USARSE PARA FORMAR PALABRAS VÁLIDAS.",
    show: "SE MARCA EN ROJO TRAS UN TIEMPO",
    example: (
      <div className="selectedWord">
        <span className="selectedLetter">
          A<span className="letterPoints">1</span>
        </span>
        <span className="selectedLetter">
          B<span className="letterPoints">3</span>
        </span>
        <span className="selectedLetter fake">
          S<span className="letterPoints">1</span>
        </span>
        <span className="selectedLetter">
          A<span className="letterPoints">1</span>
        </span>
      </div>
    ),
  },
  hidden: {
    label: "LETRA OCULTA",
    cssClass: "highlight",
    description: "UNA DE LAS LETRAS ESTARÁ OCULTA Y DEBERÁS ADIVINARLA",
    show: "SE MUESTRA TRAS UN TIEMPO",
    example: (
      <div className="selectedWord">
        <span className="selectedLetter hidden">
          <HiddenLetterIcon />
            <span className="letterPoints">1</span>
        </span>
        <span className="selectedLetter">
          B<span className="letterPoints">3</span>
        </span>
        <span className="selectedLetter">
          L<span className="letterPoints">1</span>
        </span>
        <span className="selectedLetter">
          A<span className="letterPoints">1</span>
        </span>
      </div>
    ),
  },
  still: {
    label: "LETRA ENREDADA",
    cssClass: "still",
    description: "LA LETRA PERMANECERÁ FIJA Y NO SE REORDENARÁ",
    show: "LA LETRA ENREDADA SE MARCA DE COLOR VERDE O SOLO CON UNA ENREDADERA SI FORMA PARTE DE OTRO RETO",
    example: (
      <div className="selectedWord">
        <span className="selectedLetter">
          A<span className="letterPoints">1</span>
        </span>
        <span className="selectedLetter">
          B<span className="letterPoints">3</span>
        </span>
        <span className="selectedLetter still">
          L<span className="letterPoints">1</span>
        </span>
        <span className="selectedLetter">
          A<span className="letterPoints">1</span>
        </span>
      </div>
    ),
  },
  first: {
    label: "SOLO PRIMERA LETRA",
    cssClass: "won",
    description: "AL ACERTAR, SOLO VERÁS LA PRIMERA LETRA DE CADA PALABRA",
    show: "SE MUESTRAN TODAS LAS LETRAS TRAS UN TIEMPO",
    example: (
      <div
        className="wordlist"
        style={{ "--wordlist-rows": 2, "--wordlist-columns": 2 } as React.CSSProperties}
      >
        <li className="word active">
          <span className="wordLetters">
            <span className="letter">B</span>
            <span className="letter">?</span>
            <span className="letter">?</span>
            <span className="letter">?</span>
          </span>
        </li>
        <li className="word active">
          <span className="wordLetters">
            <span className="letter">A</span>
            <span className="letter">?</span>
            <span className="letter">?</span>
            <span className="letter">?</span>
          </span>
        </li>
        <li className="word active">
          <span className="wordLetters">
            <span className="letter">L</span>
            <span className="letter">?</span>
            <span className="letter">?</span>
            <span className="letter">?</span>
          </span>
        </li>
      </div>
    ),
  },
  lightning: {
    label: "LETRA RELÁMPAGO",
    cssClass: "lightning",
    description:
      "3 VECES ANTES DE QUE SE VEAN LAS LETRAS (2 SI SE VEN PRONTO), LA LISTA DE PALABRAS SE FUNDE 2 S Y LAS CASILLAS DE ESA LETRA, YA ACERTADAS, SIGUEN APAGADAS 1 S MÁS",
    show: "LA FICHA ES AMARILLA, CON UN RAYO; PARPADEA COMO UNA LUZ QUE FALLA ANTES DE CAER",
    example: (
      <div className="selectedWord">
        <span className="selectedLetter">
          A<span className="letterPoints">1</span>
        </span>
        <span className="selectedLetter lightning">
          B<span className="letterPoints">3</span>
        </span>
        <span className="selectedLetter">
          L<span className="letterPoints">1</span>
        </span>
        <span className="selectedLetter">
          A<span className="letterPoints">1</span>
        </span>
      </div>
    ),
  },
  mirrored: {
    label: "LETRAS ESPEJADAS",
    cssClass: "mirrored",
    description: "LAS LETRAS APARECERÁN ESPEJADAS",
    show: "LAS LETRAS ESPEJADAS NO SE MARCAN DE NINGÚN COLOR",
    example: (
      <div className="selectedWord">
        <span className="selectedLetter mirrored">
          A<span className="letterPoints">1</span>
        </span>
        <span className="selectedLetter mirrored">
          B<span className="letterPoints">3</span>
        </span>
        <span className="selectedLetter mirrored">
          L<span className="letterPoints">1</span>
        </span>
        <span className="selectedLetter mirrored">
          A<span className="letterPoints">1</span>
        </span>
      </div>
    ),
  },
};

export const getMechanicInfo = (key: string): MechanicInfo | null => {
  const mechanicKey = key.toLowerCase() as MechanicKey;
  if (MECHANICS_INFO[mechanicKey]) {
    return {
      key: mechanicKey,
      ...MECHANICS_INFO[mechanicKey],
    };
  }
  return null;
};

export default MECHANICS_INFO;
