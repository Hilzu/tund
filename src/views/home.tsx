import { Layout } from "./layout.tsx";

interface HomePageProps {
  user?: { username: string } | undefined;
}

export const HomePage = ({ user }: HomePageProps) => (
  <Layout>
    <main class="container-fluid">
      <h1>Tund</h1>
      {user ?
        <>
          <p>Tervetuloa takaisin, {user.username}!</p>
          <a href="/time-entry">Näytä tuntikirjaukset</a>
          <form method="post" action="/logout">
            <button type="submit" class="secondary outline width-auto">
              Kirjaudu ulos
            </button>
          </form>
        </>
      : <>
          <p>Ole hyvä ja kirjaudu sisään jatkaaksesi tuntikirjauksia.</p>
          <a href="/login">Kirjaudu sisään</a>
        </>
      }
    </main>
  </Layout>
);
