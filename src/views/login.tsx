import { FieldErrors } from "./form.tsx";
import { Layout } from "./layout.tsx";

type LoginField = "username" | "password";

export interface LoginPageProps {
  errors?: readonly string[] | undefined;
  fieldErrors?:
    Partial<Record<LoginField, { errors: readonly string[] }>> | undefined;
  username?: string | undefined;
}

interface LoginInputProps {
  name: LoginField;
  label: string;
  type: "text" | "password";
  autocomplete: string;
  value?: string | undefined;
  errors?: readonly string[] | undefined;
}

const LoginInput = ({
  name,
  label,
  type,
  autocomplete,
  value,
  errors,
}: LoginInputProps) => {
  const invalid = errors !== undefined;
  return (
    <>
      <label for={name}>{label}</label>
      <input
        type={type}
        id={name}
        name={name}
        autocomplete={autocomplete}
        required
        value={value}
        aria-invalid={invalid ? "true" : undefined}
        aria-describedby={invalid ? `${name}-error` : undefined}
      />
      <FieldErrors id={name} errors={errors} />
    </>
  );
};

export const LoginPage = ({
  errors,
  fieldErrors,
  username,
}: LoginPageProps) => (
  <Layout errors={errors}>
    <main class="container-fluid">
      <h1>Kirjaudu sisään</h1>
      <form method="post" action="/login">
        <fieldset>
          <LoginInput
            name="username"
            label="Käyttäjätunnus"
            type="text"
            autocomplete="username"
            value={username}
            errors={fieldErrors?.username?.errors}
          />
          <LoginInput
            name="password"
            label="Salasana"
            type="password"
            autocomplete="current-password"
            errors={fieldErrors?.password?.errors}
          />
        </fieldset>

        <button type="submit">Kirjaudu sisään</button>
      </form>
    </main>
  </Layout>
);
