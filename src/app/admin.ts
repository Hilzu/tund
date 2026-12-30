import { Hono, type Context } from "hono";
import { z } from "zod";
import { createCode, getManagementCodes } from "../db/code.ts";
import { createProject, getProjects } from "../db/project.ts";
import { createUser, getUsers } from "../db/user.ts";
import {
  userRequired,
  type UserMiddlewareVariables,
} from "../middleware/session-middleware.ts";
import { dateToISODateString } from "../service/date.ts";
import { formatProject } from "../service/format.ts";
import { passwordWorkGuard } from "../service/login-guard.ts";
import {
  AdminUsers,
  AdminProjects,
  AdminCodes,
  type AdminUsersProps,
  type AdminProjectsProps,
  type AdminCodesProps,
} from "../views/admin.tsx";
import { formValue } from "./form.ts";
import { logOperation } from "./operation-log.ts";

interface AdminEnv {
  Variables: UserMiddlewareVariables;
}

export const adminApp = new Hono<AdminEnv>();

const earliestStartDate = "2000-01-01";

// A start date far in the past makes the time-entry month menu list every
// month since then, so admin typos such as year 0026 are rejected.
const isReasonableStartDate = (date: string): boolean => {
  const latest = new Date();
  latest.setFullYear(latest.getFullYear() + 1);
  return date >= earliestStartDate && date <= dateToISODateString(latest);
};

const UserForm = z.object({
  username: z.string().trim().min(1).max(256),
  password: z.string().min(1).max(1024),
  startDate: z.iso
    .date()
    .refine(
      isReasonableStartDate,
      "Aloituspäivän on oltava 1.1.2000 tai myöhemmin ja enintään vuoden päässä",
    ),
});
const ProjectForm = z.object({ name: z.string().trim().min(1).max(256) });
const CodeForm = z.object({
  projectID: z
    .string()
    .regex(/^-?\d+$/, "Valitse aktiivinen projekti")
    .transform(Number)
    .pipe(z.int({ error: "Valitse aktiivinen projekti" })),
  codeText: z.string().trim().min(1).max(256),
  label: z.string().trim().max(256),
});

const renderUsers = (
  c: Context<AdminEnv>,
  props: Partial<Omit<AdminUsersProps, "users">>,
  status: 200 | 400 | 409 | 429 = 200,
) =>
  c.html(
    AdminUsers({
      users: getUsers(),
      startDate: dateToISODateString(new Date()),
      ...props,
    }),
    status,
  );

const renderProjects = (
  c: Context<AdminEnv>,
  props: Omit<AdminProjectsProps, "projects">,
  status: 200 | 400 = 200,
) =>
  c.html(
    AdminProjects({
      projects: getProjects().map((project) => ({
        ...project,
        name: formatProject(project.projectID, project.name),
      })),
      ...props,
    }),
    status,
  );

const renderCodes = (
  c: Context<AdminEnv>,
  {
    projectID: selectedProjectID,
    ...props
  }: Omit<AdminCodesProps, "codes" | "projectOptions"> & {
    projectID?: string | undefined;
  },
  status: 200 | 400 | 409 = 200,
) => {
  return c.html(
    AdminCodes({
      codes: getManagementCodes().map((code) => ({
        ...code,
        projectName: formatProject(code.projectID, code.projectName),
      })),
      projectOptions: getProjects()
        .filter((project) => project.isActive)
        .map(({ projectID, name }) => ({
          value: String(projectID),
          label: formatProject(projectID, name),
          selected: String(projectID) === selectedProjectID,
        })),
      ...props,
    }),
    status,
  );
};

adminApp.use("*", userRequired, async (c, next) => {
  if (!c.get("user").isAdmin) {
    c.set("failureReason", "admin_required");
    return c.text("Ei käyttöoikeutta", 403);
  }
  return next();
});

adminApp.get("/", (c) => c.redirect("/admin/users"));

adminApp.get("/users", (c) =>
  renderUsers(c, {
    notice: c.req.query("created") === "1" ? "Käyttäjä lisätty." : undefined,
  }),
);

adminApp.get("/projects", (c) =>
  renderProjects(c, {
    notice: c.req.query("created") === "1" ? "Projekti lisätty." : undefined,
  }),
);

adminApp.get("/codes", (c) =>
  renderCodes(c, {
    notice: c.req.query("created") === "1" ? "Tuntikoodi lisätty." : undefined,
  }),
);

adminApp.post("/users", async (c) => {
  const body = await c.req.parseBody();
  const result = UserForm.safeParse(body);
  const fields = {
    username: formValue(body.username)?.slice(0, 256),
    startDate: formValue(body.startDate)?.slice(0, 10) ?? "",
  };
  if (!result.success) {
    c.set("failureReason", "invalid_user_form");
    return renderUsers(
      c,
      {
        ...fields,
        error: "Tarkista käyttäjätunnus, salasana ja aloituspäivä.",
        fieldErrors: z.flattenError(result.error).fieldErrors,
      },
      400,
    );
  }
  const attempt = await passwordWorkGuard.run(() => createUser(result.data));
  if (attempt.limited) {
    c.set("failureReason", "password_work_saturated");
    c.header("Retry-After", String(attempt.retryAfter));
    return renderUsers(
      c,
      {
        ...fields,
        error:
          "Liian monta samanaikaista pyyntöä. Yritä hetken kuluttua uudelleen.",
      },
      429,
    );
  }
  if (!attempt.value) {
    c.set("failureReason", "username_already_exists");
    return renderUsers(
      c,
      {
        ...fields,
        fieldErrors: { username: ["Käyttäjätunnus on jo käytössä"] },
      },
      409,
    );
  }
  logOperation(c, "admin.user.create", c.get("user").userID, {
    targetUserID: attempt.value.userID,
  });
  return c.redirect("/admin/users?created=1", 303);
});

adminApp.post("/projects", async (c) => {
  const body = await c.req.parseBody();
  const result = ProjectForm.safeParse(body);
  if (!result.success) {
    c.set("failureReason", "invalid_project_form");
    return renderProjects(
      c,
      {
        projectName: formValue(body.name)?.slice(0, 256),
        fieldErrors: { name: ["Anna projektin nimi (enintään 256 merkkiä)"] },
      },
      400,
    );
  }
  const { userID } = c.get("user");
  const projectID = createProject(result.data.name, userID);
  logOperation(c, "admin.project.create", userID, { projectID });
  return c.redirect("/admin/projects?created=1", 303);
});

adminApp.post("/codes", async (c) => {
  const body = await c.req.parseBody();
  const result = CodeForm.safeParse(body);
  const fields = {
    projectID: formValue(body.projectID)?.slice(0, 17),
    codeText: formValue(body.codeText)?.slice(0, 256),
    codeLabel: formValue(body.label)?.slice(0, 256),
  };
  if (!result.success) {
    c.set("failureReason", "invalid_billing_code_form");
    return renderCodes(
      c,
      {
        ...fields,
        error: "Tarkista projekti, tuntikoodi ja nimi.",
        fieldErrors: z.flattenError(result.error).fieldErrors,
      },
      400,
    );
  }
  const { projectID, codeText, label } = result.data;
  const { userID } = c.get("user");
  const outcome = createCode({
    projectID,
    codeText,
    label: label || codeText,
    createdBy: userID,
  });
  if (outcome === "missing-project") {
    c.set("failureReason", "project_unavailable");
    return renderCodes(
      c,
      {
        ...fields,
        fieldErrors: { projectID: ["Valitse aktiivinen projekti"] },
      },
      400,
    );
  }
  if (outcome === "duplicate") {
    c.set("failureReason", "billing_code_already_exists");
    return renderCodes(
      c,
      {
        ...fields,
        fieldErrors: {
          codeText: ["Tuntikoodi on jo käytössä tässä projektissa"],
        },
      },
      409,
    );
  }
  logOperation(c, "admin.billing_code.create", userID, {
    projectID,
    codeID: outcome,
  });
  return c.redirect("/admin/codes?created=1", 303);
});
