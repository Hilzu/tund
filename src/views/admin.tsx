import type { Child } from "hono/jsx";
import type { getManagementCodes } from "../db/code.ts";
import type { getProjects } from "../db/project.ts";
import type { User } from "../db/user.ts";
import { FormInput, FormSelect, type SelectOption } from "./form.tsx";
import { Layout } from "./layout.tsx";

interface Feedback {
  notice?: string | undefined;
  error?: string | undefined;
}

const tabs = [
  { id: "users", label: "Käyttäjät" },
  { id: "projects", label: "Projektit" },
  { id: "codes", label: "Tuntikoodit" },
] as const;

const AdminPage = ({
  tab,
  notice,
  error,
  children,
}: Feedback & { tab: (typeof tabs)[number]["id"]; children: Child }) => (
  <Layout errors={error ? [error] : undefined}>
    <main class="container">
      <a href="/">Etusivu</a>
      <h1>Hallinta</h1>
      <nav aria-label="Hallinnan osiot">
        <ul>
          {tabs.map(({ id, label }) => (
            <li>
              <a
                href={`/admin/${id}`}
                aria-current={tab === id ? "page" : undefined}
              >
                {tab === id ?
                  <strong>{label}</strong>
                : label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {notice && <p role="status">{notice}</p>}
      {children}
    </main>
  </Layout>
);

export interface AdminUsersProps extends Feedback {
  fieldErrors?:
    | Partial<Record<"username" | "password" | "startDate", string[]>>
    | undefined;
  users: (Omit<User, "startDate"> & { startDate: string })[];
  startDate: string;
  username?: string | undefined;
}

export const AdminUsers = (props: AdminUsersProps) => (
  <AdminPage tab="users" notice={props.notice} error={props.error}>
    <h2>Käyttäjät</h2>
    <div class="overflow-auto">
      <table>
        <thead>
          <tr>
            <th scope="col">Käyttäjätunnus</th>
            <th scope="col">Aloituspäivä</th>
            <th scope="col">Rooli</th>
          </tr>
        </thead>
        <tbody>
          {props.users.map(({ username, startDate, isAdmin }) => (
            <tr>
              <td>{username}</td>
              <td>{startDate}</td>
              <td>{isAdmin ? "Ylläpitäjä" : "Käyttäjä"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <form method="post" action="/admin/users">
      <h2>Lisää käyttäjä</h2>
      <FormInput
        id="username"
        name="username"
        errors={props.fieldErrors?.username}
        label="Käyttäjätunnus"
        type="text"
        value={props.username}
        required
      />
      <FormInput
        id="password"
        name="password"
        errors={props.fieldErrors?.password}
        label="Salasana"
        type="password"
        autocomplete="new-password"
        required
      />
      <FormInput
        id="start-date"
        name="startDate"
        errors={props.fieldErrors?.startDate}
        label="Aloituspäivä"
        type="date"
        value={props.startDate}
        required
      />
      <button type="submit">Lisää käyttäjä</button>
    </form>
  </AdminPage>
);

export interface AdminProjectsProps extends Feedback {
  fieldErrors?: { name?: string[] } | undefined;
  projects: ReturnType<typeof getProjects>;
  projectName?: string | undefined;
}

export const AdminProjects = (props: AdminProjectsProps) => (
  <AdminPage tab="projects" notice={props.notice} error={props.error}>
    <h2>Projektit</h2>
    {props.projects.length === 0 ?
      <p>Ei projekteja.</p>
    : <div class="overflow-auto">
        <table>
          <thead>
            <tr>
              <th scope="col">Nimi</th>
              <th scope="col">Tila</th>
            </tr>
          </thead>
          <tbody>
            {props.projects.map(({ name, isActive }) => (
              <tr>
                <td>{name}</td>
                <td>{isActive ? "Aktiivinen" : "Ei aktiivinen"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    }
    <form method="post" action="/admin/projects">
      <h2>Lisää projekti</h2>
      <FormInput
        id="project-name"
        name="name"
        errors={props.fieldErrors?.name}
        label="Projektin nimi"
        type="text"
        value={props.projectName}
        required
      />
      <button type="submit">Lisää projekti</button>
    </form>
  </AdminPage>
);

export interface AdminCodesProps extends Feedback {
  fieldErrors?:
    Partial<Record<"projectID" | "codeText" | "label", string[]>> | undefined;
  codes: ReturnType<typeof getManagementCodes>;
  projectOptions: SelectOption[];
  codeText?: string | undefined;
  codeLabel?: string | undefined;
}

export const AdminCodes = (props: AdminCodesProps) => (
  <AdminPage tab="codes" notice={props.notice} error={props.error}>
    <h2>Tuntikoodit</h2>
    {props.codes.length === 0 ?
      <p>Ei tuntikoodeja.</p>
    : <div class="overflow-auto">
        <table>
          <thead>
            <tr>
              <th scope="col">Projekti</th>
              <th scope="col">Koodi</th>
              <th scope="col">Nimi</th>
              <th scope="col">Tila</th>
            </tr>
          </thead>
          <tbody>
            {props.codes.map(({ projectName, codeText, label, isActive }) => (
              <tr>
                <td>{projectName}</td>
                <td>{codeText}</td>
                <td>{label}</td>
                <td>{isActive ? "Aktiivinen" : "Ei aktiivinen"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    }
    <h2>Lisää tuntikoodi</h2>
    {props.projectOptions.length === 0 ?
      <p>
        Lisää ensin <a href="/admin/projects">aktiivinen projekti</a>.
      </p>
    : <form method="post" action="/admin/codes">
        <FormSelect
          id="code-project"
          name="projectID"
          errors={props.fieldErrors?.projectID}
          label="Projekti"
          options={[
            { value: "", label: "Valitse projekti" },
            ...props.projectOptions,
          ]}
        />
        <FormInput
          id="code-text"
          name="codeText"
          errors={props.fieldErrors?.codeText}
          label="Tuntikoodi"
          type="text"
          value={props.codeText}
          required
        />
        <FormInput
          id="code-label"
          name="label"
          errors={props.fieldErrors?.label}
          label="Tuntikoodin nimi (valinnainen)"
          type="text"
          value={props.codeLabel}
        />
        <button type="submit">Lisää tuntikoodi</button>
      </form>
    }
  </AdminPage>
);
