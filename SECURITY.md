# Security policy

## Supported versions

tund has no versioned releases. Security fixes are made on the `main` branch
only, so run the latest `main` to get them.

## Reporting a vulnerability

Please do not report security vulnerabilities in public issues, pull requests
or discussions.

Report them privately through GitHub instead: open the repository's
**Security** tab and choose **Report a vulnerability**. See GitHub's guide to
[privately reporting a security vulnerability](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability).

Include as much of the following as you can:

- the affected part of the application, such as a route, form or command-line
  script
- steps to reproduce, or a proof of concept
- the impact, for example what an attacker could read or change
- the commit you tested against

You should get a reply within a week. Once the issue is confirmed, a fix is
made on `main` and a security advisory is published crediting the reporter,
unless you ask not to be named.

tund is maintained in spare time, so there is no bug bounty.

## Scope

In scope are vulnerabilities in this repository's code, its Docker image and
its default configuration, such as authentication or session bypass, cross-site
scripting, cross-site request forgery, SQL injection, or one user reading or
changing another user's time entries.

Out of scope:

- deployments that ignore the README, for example serving tund over plain
  HTTP or with a weak `COOKIE_SECRET`
- denial of service by sending large amounts of traffic
- vulnerabilities in dependencies that tund's code doesn't reach; report those
  to the dependency's maintainers
