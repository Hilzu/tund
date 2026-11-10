type Errors = readonly string[] | undefined;

interface FieldProps {
  id: string;
  name: string;
  label: string;
  containerClass?: string | undefined;
  labelClass?: string | undefined;
  inputClass?: string | undefined;
  form?: string | undefined;
  required?: boolean | undefined;
  errors?: Errors;
}

export interface FormInputProps extends FieldProps {
  type: "date" | "number" | "text";
  value?: string | undefined;
  placeholder?: string | undefined;
  autocomplete?: string | undefined;
  step?: string | undefined;
}

export interface SelectOption {
  value: string;
  label: string;
  selected?: boolean | undefined;
}

export interface FormSelectProps extends FieldProps {
  options: readonly SelectOption[];
}

const classNames = (...names: (string | undefined)[]): string =>
  names.filter(Boolean).join(" ");

const hasErrors = (errors: Errors): errors is readonly string[] =>
  errors !== undefined && errors.length > 0;

const errorAttributes = (id: string, errors: Errors) =>
  hasErrors(errors) ?
    { "aria-invalid": "true", "aria-describedby": `${id}-error` }
  : {};

export const FieldErrors = ({ id, errors }: { id: string; errors: Errors }) =>
  hasErrors(errors) ?
    <small id={`${id}-error`}>
      {errors.map((error) => `${error}.`).join(" ")}
    </small>
  : null;

export const FormInput = (props: FormInputProps) => (
  <div class={classNames("form-input-container", props.containerClass)}>
    <label for={props.id} class={props.labelClass}>
      {props.label}
    </label>
    <input
      type={props.type}
      id={props.id}
      name={props.name}
      value={props.value ?? ""}
      class={classNames("form-input", props.inputClass)}
      form={props.form}
      placeholder={props.placeholder}
      autocomplete={props.autocomplete}
      step={props.step}
      required={props.required}
      {...errorAttributes(props.id, props.errors)}
    />
    <FieldErrors id={props.id} errors={props.errors} />
  </div>
);

export const FormSelect = (props: FormSelectProps) => (
  <div class={classNames("form-select-container", props.containerClass)}>
    <label for={props.id} class={props.labelClass}>
      {props.label}
    </label>
    <select
      id={props.id}
      name={props.name}
      class={props.inputClass}
      form={props.form}
      required={props.required}
      {...errorAttributes(props.id, props.errors)}
    >
      {props.options.map((option) => (
        <option value={option.value} selected={option.selected}>
          {option.label}
        </option>
      ))}
    </select>
    <FieldErrors id={props.id} errors={props.errors} />
  </div>
);
