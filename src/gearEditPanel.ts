export interface GearEditPanel {
  rootElement: HTMLDivElement;
  //applyButton: HTMLButtonElement;
  setApplyButtonFunction: (fn: () => void) => void;
  getToothCount: () => number;
  setToothCount: (numTeeth: number) => void;
  setPressureAngle: (degrees: number) => void;
  getPressureAngle: () => number;
}

export const createGearEditPanel = (): GearEditPanel => {
  const rootElement = document.createElement("div");

  let applyButtonFunction: () => void = () => {
    console.log("an applyButtonFunction function was not provided");
  };
  let pressureAngle = 30;
  let toothCount = 40;

  const createNumberInput = (
    label: string,
    initialValue: number,
    min: number,
    max: number,
    integer: boolean,
    unit: string,
    onChange: (value: number) => void,
  ): HTMLDivElement => {
    const container = document.createElement("div");
    const labelElement = document.createElement("label");
    const input = document.createElement("input");
    const unitElement = document.createElement("span");
    let lastValidValue: number = initialValue;

    labelElement.textContent = label;
    labelElement.htmlFor = `gear-${label.toLowerCase().replace(/\s+/g, "-")}`;

    input.id = labelElement.htmlFor;
    input.type = "text";
    input.inputMode = integer ? "numeric" : "decimal";
    input.value = String(initialValue);

    const setValue = (value: number) => {
      value = boundNextValue(value);
      input.value = String(value);
      lastValidValue = value;
      onChange(value);
    };

    const isValidInput = (text: string) =>
      integer ? /^\d*$/.test(text) : /^\d*\.?\d*$/.test(text);

    const boundNextValue = (nextValue: number): number => {
      if (!Number.isFinite(nextValue)) {
        throw new TypeError(`${label} must be a finite number`);
      }
      nextValue = Math.min(max, Math.max(min, nextValue));
      if (integer) nextValue = Math.round(nextValue);
      return nextValue;
    };

    const checkReEnableButton = (nextValue: number) => {
      if (boundNextValue(nextValue) !== lastValidValue) {
        applyButton.disabled = false;
        applyButton.textContent = "Apply";
      } else {
        applyButton.disabled = true;
        applyButton.textContent = "Applied";
      }
    };

    input.addEventListener("beforeinput", (event: InputEvent) => {
      let start = input.selectionStart ?? 0;
      let end = input.selectionEnd ?? start;

      if (event.data === null) {
        if (start === end && start > 0) {
          start -= 1;
        }
        const next = input.value.slice(0, start) + input.value.slice(end);
        console.log(next);
        checkReEnableButton(Number(next));
        return;
      }

      const next =
        input.value.slice(0, start) + event.data + input.value.slice(end);

      if (!isValidInput(next)) event.preventDefault();
      else {
        checkReEnableButton(Number(next));
      }
    });

    input.addEventListener("paste", (event: ClipboardEvent) => {
      const pasted = event.clipboardData?.getData("text") ?? "";
      const start = input.selectionStart ?? 0;
      const end = input.selectionEnd ?? start;
      const next =
        input.value.slice(0, start) + pasted + input.value.slice(end);

      if (!isValidInput(next)) event.preventDefault();
      else {
        checkReEnableButton(Number(next));
      }
    });

    input.addEventListener("change", () => {
      if (input.value === "" || !Number.isFinite(Number(input.value))) {
        checkReEnableButton(initialValue);
        setValue(initialValue);
        return;
      }
      checkReEnableButton(Number(input.value));
      setValue(Number(input.value));
    });

    input.addEventListener("keydown", (event: KeyboardEvent) => {
      if (event.key === "Enter") {
        const value = Number(input.value);
        setValue(value);
        applyButtonFunction();
        event.preventDefault();
      }
    });

    unitElement.textContent = unit;
    container.append(labelElement, input, unitElement);

    return container;
  };

  rootElement.style.cssText = `
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding-left: 20px;
      padding-top: 10px;
    `;

  const heading = document.createElement("div");
  heading.textContent = "Gear Parameters";
  heading.style.fontSize = "25px";
  heading.style.fontWeight = "bold";

  const toothCountInput = createNumberInput(
    "Tooth Count: ",
    toothCount,
    4,
    200,
    true,
    "",
    (value) => {
      toothCount = value;
    },
  );

  const pressureAngleInput = createNumberInput(
    "Pressure Angle: ",
    pressureAngle,
    15,
    45,
    false,
    "°",
    (value) => {
      pressureAngle = value;
    },
  );

  const applyButton = document.createElement("button");
  applyButton.type = "button";
  applyButton.textContent = "Apply";
  applyButton.style.width = "fit-content";

  rootElement.append(heading, toothCountInput, pressureAngleInput, applyButton);

  return {
    rootElement,
    setApplyButtonFunction: (fn: () => void) => {
      applyButtonFunction = () => {
        fn();
        applyButton.disabled = true;
        applyButton.textContent = "Applied";
      };
      applyButton.onclick = () => {
        applyButtonFunction();
      };
    },
    getToothCount: () => toothCount,
    setToothCount: (value) => {
      toothCount = Math.round(Math.min(200, Math.max(4, value)));
      toothCountInput.querySelector("input")!.value = String(toothCount);
    },
    getPressureAngle: () => pressureAngle,
    setPressureAngle: (value) => {
      pressureAngle = Math.min(45, Math.max(0, value));
      pressureAngleInput.querySelector("input")!.value = String(pressureAngle);
    },
  };
};
