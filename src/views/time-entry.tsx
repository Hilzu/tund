import {
  FormInput,
  type FormInputProps,
  FormSelect,
  type FormSelectProps,
} from "./form.tsx";
import { Layout } from "./layout.tsx";

export interface TimeEntryPageProps {
  errors?: readonly string[] | undefined;
  exportHref: string;
  fields: {
    month: FormSelectProps;
    entryDate: FormInputProps;
    repeatUntil: FormInputProps;
    code: FormSelectProps;
    hours: FormInputProps;
    description: FormInputProps;
  };
  hoursByCode: readonly { codeLabel: string; hours: string }[];
  totalHours: string;
  calendarItems: readonly { date: number; className: string }[];
  timeEntries: readonly {
    timeEntryID: number;
    entryDate: string;
    codeLabel: string;
    hours: string;
    description: string | null;
  }[];
}

const weekdays = ["Ma", "Ti", "Ke", "To", "Pe", "La", "Su"];

export const TimeEntryPage = ({
  errors,
  exportHref,
  fields,
  hoursByCode,
  totalHours,
  calendarItems,
  timeEntries,
}: TimeEntryPageProps) => (
  <Layout errors={errors}>
    <main class="container-fluid">
      <h1>Tuntikirjaukset</h1>

      <section class="time-entry-overview">
        <div class="time-entry-overview-actions">
          <form method="get" class="no-margin">
            <FormSelect {...fields.month} />
          </form>
          <div>
            <a id="export-button" href={exportHref} role="button" download>
              Vie Exceliin
            </a>
          </div>
        </div>
        <div>
          <table>
            {hoursByCode.map(({ codeLabel, hours }) => (
              <tr>
                <td>{codeLabel}</td>
                <td>{hours} t</td>
              </tr>
            ))}
            <tr>
              <td>
                <strong>Yhteensä</strong>
              </td>
              <td>
                <strong>{totalHours} t</strong>
              </td>
            </tr>
          </table>
        </div>
        <div class="cal-grid-item">
          <div class="cal-container">
            {weekdays.map((weekday) => (
              <div class="cal-weekday">{weekday}</div>
            ))}
            {calendarItems.map(({ date, className }) => (
              <div class={`cal-day ${className}`}>{date}</div>
            ))}
          </div>
        </div>
      </section>

      <section>
        <p class="time-entry-form-help">
          Toistoväli lisää kirjauksen arkipäiville ja jättää olemassa olevat
          kirjaukset ennalleen.
        </p>
        <form class="new-time-entry" method="post">
          <FormInput {...fields.entryDate} />
          <FormInput {...fields.repeatUntil} />
          <FormSelect {...fields.code} />
          <FormInput {...fields.hours} />
          <FormInput {...fields.description} />
          <div class="new-time-entry-submit">
            <button type="submit" name="_action" value="create">
              Lisää
            </button>
          </div>
        </form>
      </section>

      <section class="overflow-auto">
        <table>
          <thead>
            <tr>
              <th>Päivämäärä</th>
              <th>Koodi</th>
              <th>Tunnit</th>
              <th>Kuvaus</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {timeEntries.map((entry) => (
              <tr>
                <td>{entry.entryDate}</td>
                <td>{entry.codeLabel}</td>
                <td>{entry.hours}</td>
                <td>{entry.description}</td>
                <td class="time-entry-actions">
                  <form method="post" class="no-margin">
                    <input
                      type="hidden"
                      name="timeEntryID"
                      value={String(entry.timeEntryID)}
                    />
                    <button
                      type="submit"
                      class="outline no-margin"
                      name="_action"
                      value="delete"
                      aria-label="Poista tuntikirjaus"
                    >
                      🗑️
                    </button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>

    <script type="module" src="/static/time-entry.js"></script>
  </Layout>
);
