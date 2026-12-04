# MOTSELL Compose Check

A small, offline readiness checklist for migrating **your own** Docker Compose project. Analyze one normalized JSON snapshot, or compare source and destination snapshots before moving a service. It reports review cues for persistent data, physical volume names, host files, images, startup dependencies and external resources. It is not a Compose validator, security scanner, backup utility or deployment tool.

Try the browser version without installing Node.js: [English](https://motsell.com/tools/motsell-compose-check-en.html?utm_source=github&utm_medium=repository&utm_campaign=compose_check_20261119&utm_content=browser_tool) · [Русский](https://motsell.com/tools/motsell-compose-check.html?utm_source=github&utm_medium=repository&utm_campaign=compose_check_20261119&utm_content=browser_tool). The browser checker keeps the supplied JSON on your device. Do not share normalized JSON that contains secrets.

Working in VS Code? The [manual editor preview](https://github.com/motsell/compose-check/releases/tag/editor-v0.1.0) compares two local JSON exports and shows the findings in Output. Install the VSIX from GitHub Releases after checking its SHA-256; it is not a registry listing. Tested on VS Code 1.148.0, macOS ARM64, with remote/web windows unsupported.

Using Dev Containers with Node.js 22 or newer on Linux? Add `"ghcr.io/motsell/compose-check/compose-check:0.2.1": {}` to `features` in `devcontainer.json`. The Feature installs the CLI without npm. The [release archive and checksum](https://github.com/motsell/compose-check/releases/tag/devcontainer-v0.2.1) are also available.

The [Buildkite plugin (v0.1.0)](https://github.com/motsell/compose-check-buildkite-plugin/tree/08fc1f857acee2c977f5e20c746e3589414367f1) compares two prepared JSON files in the checkout before the command step runs. Use it in trusted jobs and pin the reviewed commit.

## Optional Agent Skill / Скилл для агентов

[Compose migration preflight](skills/compose-migration-preflight/SKILL.md) is a provider-neutral, read-only checklist for an agent reviewing a move or project split. It works without installing the checker; it does not authorize deployment, access to a host, or automatic installation of tools.

Review the skill before installing it. If you choose the official [Skills CLI](https://vercel.com/kb/guide/agent-skills-creating-installing-and-sharing-reusable-agent-context), select only this skill:

```sh
npx skills add motsell/compose-check --skill compose-migration-preflight
```

The skill ships no executable scripts. In sensitive environments, use a reviewed revision and inspect changes before updating. It helps plan verification; it never certifies a migration or requires a purchase.

Скилл сравнивает конфигурации до переноса и отделяет проверку настроек от фактического восстановления данных. Команды на сервере и изменение инфраструктуры требуют отдельного разрешения.

## English

Requires a supported Node.js LTS release (22 or newer). No runtime dependencies. No daemons or credentials.

Install comparison mode from [npm, version 0.2.1](https://www.npmjs.com/package/@motsell/compose-check/v/0.2.1):

```sh
npm install -g @motsell/compose-check@0.2.1
```

The earlier [0.2.0 GitHub release package](https://github.com/motsell/compose-check/releases/tag/v0.2.0) remains available unchanged.

Run from a source checkout without installing the package:

```sh
node bin/compose-check.mjs --file examples/compose.json
docker compose config --format json | node bin/compose-check.mjs --json
```

The installed command accepts the same arguments:

```sh
motsell-compose-check --file ./normalized-compose.json --json
docker compose config --format json | motsell-compose-check
```

The `docker compose` command is run by you, not by this tool. Docker Compose may resolve environment variables and include sensitive values in its output. Prefer piping directly; do not share normalized JSON or store it in public locations. Use the tool only with configurations you are authorized to review.

### Input and output

- UTF-8 normalized `docker compose config --format json` output from stdin, or an explicitly named regular file with `--file PATH`. Do not use `--no-normalize`. The checker does not accept YAML, URLs, symlinks to files, pipes as file arguments, or other special files. For actual piped input, omit `--file`.
- Input limit: 250,000 **bytes**, 1–80 services, ordinary Compose service names of up to 64 characters. If legacy string mappings or incomplete normalized mappings appear, the checker reports review cues; it is not an exhaustive schema validator.
- `--json` emits a JSON report on stdout: `schemaVersion`, `services`, `possibleDatabases`, `publishedPortEntries`, and findings with stable `code`, `priority` and `service` fields. `service` is the 1-based ordinal in parsed service property order (as returned by JavaScript `Object.keys`; integer-like keys first), or `null` for project-wide cues. Direct names are not returned. Treat `important` and `review` as checklist priorities, not established vulnerabilities, failed backups, or confirmed exposure. For invalid input, stdout is empty; `--json` emits a fixed `{ "schemaVersion": 1, "error": "CODE" }` object on stderr.
- `--lang ru` selects the Russian human-readable report; JSON codes remain language-independent. `--help` lists options.
- Exit `0`: input analyzed with no `important` findings; `review` findings may remain. Exit `1`: one or more `important` findings. Exit `2`: invalid arguments, unreadable input, or invalid JSON/configuration. A zero exit code does not certify readiness.

### Compare source and destination

Export both projects with the same `docker compose config --format json` command and keep the exports private; remove sensitive values. Compare two ordinary local files:

```sh
motsell-compose-check --file ./source.json --compare ./destination.json
motsell-compose-check --file ./source.json --compare ./destination.json --lang ru --json
```

Each snapshot has the same 250,000-byte and 1–80-service limits; comparison also bounds nesting, resource/mount counts and the number of review items. It compares normalized metadata such as physical volume/network names, changes to mount sources, image/platform, ports, service dependencies and health checks. It does not inspect the contents of volumes or secrets, or compare private environment values.

The comparison JSON has `schemaVersion: 1`, `mode: "compare"`, `status: "manual_review_required"`, source/destination service counts and `findings`. Each finding has a fixed `code`, `priority`, `scope`, source/destination ordinal (or `null`), and optional mount ordinals (`sourceItem`, `destinationItem`). Ordinals refer to the corresponding parsed snapshot, not a shared ID. The existing exit codes apply; errors identify the input side without printing its path or values. Even an empty findings list is not proof of restored data or a working deployment.

In a [real Compose normalization test with the synthetic PostgreSQL/Caddy starter](https://github.com/motsell/motsell/blob/775d47cc600090454fe851023a94c78f0ace8026/notes/compose-project-name.md), 0.2.0 found three changed physical volume names and two changed network names when the same project moved to a differently named directory. Using the same explicit project name eliminated those name changes, while bind-mount and build-context differences remained. No containers were started or volumes created; this was a configuration comparison, not data recovery.

The separate [PostgreSQL restore drill](https://github.com/motsell/compose-migration-lab) runs that empty-volume scenario in a disposable Linux VM, restores three synthetic rows, and verifies the target after a restart while leaving the source intact. It tests recovery, not just configuration. No hosting purchase is required.

Before choosing a destination disk, [estimate space for the restored database, retained dumps and temporary files](https://motsell.com/en/vps-docker?utm_source=github&utm_medium=repository&utm_campaign=compose_check_20261119&utm_content=disk_fit_en#migration-disk-fit). The worksheet uses the sizes you enter; it does not measure your database.

Moving one Linux Compose project with a single PostgreSQL database? [Ask MOTSELL to assess the move](mailto:support@motsell.com?subject=%5BMOTSELL%20Docker%20Assessment%5D%20%D0%9F%D1%80%D0%B5%D0%B4%D0%B2%D0%B0%D1%80%D0%B8%D1%82%D0%B5%D0%BB%D1%8C%D0%BD%D0%B0%D1%8F%20%D0%BE%D1%86%D0%B5%D0%BD%D0%BA%D0%B0%20%D0%BF%D0%B5%D1%80%D0%B5%D0%BD%D0%BE%D1%81%D0%B0%20Docker%2FPostgreSQL&body=I%27d%20like%20a%20preliminary%20assessment%20for%20moving%20one%20Linux%20Docker%20Compose%20project%20with%20one%20PostgreSQL%20database%20to%20a%20MOTSELL%20VPS.%0D%0ACurrent%20setup%3A%0D%0APermission%20to%20move%20the%20project%20and%20its%20data%3A%0D%0AApproximate%20database%20size%20and%20any%20other%20persistent%20data%3A%0D%0ALogical%20backup%20available%2C%20and%20restore%20tested%3A%0D%0AWrite%20pause%20and%20rollback%20plan%3A%0D%0ASource%3A%20Compose%20Check%20GitHub%20repository%0D%0AThis%20request%20is%20not%20an%20order%20or%20permission%20to%20access%20the%20project.%20I%20will%20not%20attach%20passwords%2C%20keys%2C%20database%20dumps%20or%20other%20files.) before ordering a VPS. We'll review whether the project fits, including your backup and rollback plan. Any access, migration work and its terms are agreed separately. Don't send credentials or database dumps.

The existing GitHub Action still analyzes one snapshot; comparison is available through the CLI.

### What it does not do

The tool never starts Docker, runs shell commands, connects to a host, checks port reachability, downloads images, reads `.env` or other referenced files, creates backups, changes files, transmits input or collects telemetry. It only reads the input explicitly provided. Reports contain fixed messages/codes and counters, not source paths, service names, parsed environment values, image references or raw parse errors. The program cannot determine whether the filesystem you chose is locally mounted or backed by remote storage.

Database/cache detection and port cues are conservative heuristics based on a few common names, images and port numbers. An apparent mount may not cover the real data directory; a published port is not a reachability test. Review the findings, verify application requirements, test restoration and inspect the target environment separately.

Related documentation: [Docker Compose quick-start and tested starter](https://motsell.com/en/vps-docker?utm_source=github&utm_medium=repository&utm_campaign=compose_check_20261119&utm_content=readme_main_quick_start#docker-quick-start). The CLI works offline without these links. [See monthly VPS plans in Germany and Finland](https://motsell.com/en/vps-docker?utm_source=github&utm_medium=repository&utm_campaign=compose_check_20261119&utm_content=readme_main_order#order).

Moving a Next.js app from Vercel? [Plan a VPS migration](https://motsell.com/en/guides/vps-for-websites?utm_source=github&utm_medium=repository&utm_campaign=vercel_migration_20261120&utm_content=compose_readme_en), including managed services that a Compose checklist cannot account for automatically.

### Optional GitHub Action for a manual migration review

In a manually started (`workflow_dispatch`) job on a standard Linux runner, after your trusted source checkout, add this step. Replace the placeholder with the full commit SHA of the reviewed Action release. The file must be a regular, workspace-relative normalized JSON file; symlinks, URL and parent-directory paths are not accepted.

```yaml
- uses: motsell/compose-check@<reviewed-release-commit-sha>
  with:
    json_file: migration/compose.normalized.json
    fail_on_important: 'false'
```

Use a non-secret fixture or prepare the file in a separate trusted step. Do not check resolved secrets into the repository, print normalized JSON, upload it as an artifact, or pass it through workflow inputs. Avoid running this job on untrusted PRs or concurrently modifying the workspace. Use read-only repository permissions and avoid persisting checkout credentials. The Action itself does not execute Docker, request a token, send files, install packages, or call remote services; it wraps the existing CLI and prints only its fixed checklist messages and counters. Important cues are advisory by default. Set `fail_on_important: 'true'` to opt into a nonzero result for important cues; invalid input and checker failures always fail. This is not a deploy gate or security certification.

## Русский

Локальная предварительная проверка готовности **вашего** Docker Compose-проекта к переносу. Подсказки охватывают тома и резервные копии, публикацию портов, зависимости от файлов хоста, порядок запуска, архитектуру и внешние ресурсы. Это не валидатор спецификации Compose, не аудит безопасности и не средство миграции.

Нужна поддерживаемая LTS-версия Node.js (22 или новее). Установки дополнительных зависимостей не требуется.

Для Linux-контейнера с Node.js 22 или новее добавьте `"ghcr.io/motsell/compose-check/compose-check:0.2.1": {}` в раздел `features` файла `devcontainer.json`. CLI установится без npm. [Архив релиза и контрольная сумма](https://github.com/motsell/compose-check/releases/tag/devcontainer-v0.2.1) тоже доступны.

[Плагин для Buildkite (v0.1.0)](https://github.com/motsell/compose-check-buildkite-plugin/tree/08fc1f857acee2c977f5e20c746e3589414367f1) сравнивает два подготовленных JSON-файла в рабочей копии репозитория до запуска команды. Закрепите версию по SHA проверенного коммита и используйте плагин только в доверенных заданиях.

Сравнение конфигураций доступно в [npm 0.2.1](https://www.npmjs.com/package/@motsell/compose-check/v/0.2.1) и в предыдущем [релизе 0.2.0 на GitHub](https://github.com/motsell/compose-check/releases/tag/v0.2.0):

```sh
npm install -g @motsell/compose-check@0.2.1
```

Из каталога локального релиза:

```sh
node bin/compose-check.mjs --file examples/compose.json --lang ru
docker compose config --format json | node bin/compose-check.mjs --json
```

Команду Docker Compose запускает сам пользователь; она может подставить значения окружения и включить чувствительные данные в JSON. Предпочтительнее передавать вывод по каналу stdin, не сохранять его в публичных местах и не отправлять третьим лицам. Проверяйте только конфигурации, к которым у вас есть разрешённый доступ.

- Ввод: нормализованный JSON в UTF-8 через stdin или обычный явно указанный файл (`--file PATH`). Не используйте `--no-normalize`. YAML, URL, символические ссылки и специальные файлы не поддерживаются.
- Лимиты: 250 000 байт, 1–80 сервисов, обычные имена Compose длиной до 64 символов.
- `--lang ru`: русский текст. `--json`: машиночитаемый отчёт со стабильными кодами, важностью (`important` / `review`) и порядковым номером сервиса (начиная с 1, `null` — замечание ко всему проекту). Имена сервисов, пути, значения секретов не печатаются.
- Код выхода `0` — анализ завершён без важных подсказок; `review` при этом возможны. `1` — есть важные подсказки. `2` — некорректный ввод, аргументы или ошибка чтения. При `--json` ошибка возвращается в stderr. Нулевой код не гарантирует успешный перенос.
- Инструмент не запускает Docker или другие процессы, не читает `.env` и упомянутые в JSON файлы, не проверяет доступность портов, не изменяет файлы и не отправляет телеметрию. Базы и кеши определяются эвристически; результат нужно проверить вручную, в том числе реальным восстановлением резервной копии.

### Сравнение исходного и нового проекта

Сохраните два приватных нормализованных JSON, полученных одной командой Compose. Удалите чувствительные значения. Затем сравните файлы:

```sh
motsell-compose-check --file ./source.json --compare ./destination.json --lang ru
```

Проверка отмечает изменения физических имён томов и сетей, подключений, образов, платформ, портов и условий запуска. Отчёт содержит только коды и порядковые номера в соответствующем файле, не имена, пути и значения секретов. JSON-режим возвращает `mode: "compare"`, `status: "manual_review_required"`, счётчики и подсказки; коды выхода прежние. Совпадение конфигураций не означает, что данные перенесены или сервис работает.

В [эксперименте с нормализацией тестового проекта PostgreSQL/Caddy](https://github.com/motsell/motsell/blob/775d47cc600090454fe851023a94c78f0ace8026/notes/compose-project-name.md) версия 0.2.0 обнаружила три изменившихся имени томов и два имени сетей после смены каталога. Явное одинаковое имя проекта устранило эти различия; изменения путей bind mount и build context остались. Контейнеры не запускались, данные не восстанавливали.

Отдельный [практикум по восстановлению PostgreSQL](https://github.com/motsell/compose-migration-lab/blob/main/README.ru.md) воспроизводит смену тома уже на запущенных контейнерах. В одноразовой Linux-VM восстанавливаем три тестовые записи и проверяем их после перезапуска; исходный том остаётся нетронутым.

Перед выбором диска [посчитайте, сколько места займут восстановленная база, сохранённые дампы и временные файлы](https://motsell.com/ru/vps-docker?utm_source=github&utm_medium=repository&utm_campaign=compose_check_20261119&utm_content=disk_fit_ru#migration-disk-fit). Калькулятор использует ваши оценки объёмов, а не измеряет базу сам.

GitHub Action — необязательная обёртка CLI для ручного запуска (`workflow_dispatch`) в доверенной рабочей среде. Она, как и прежде, анализирует один JSON. Передаётся только путь к уже подготовленному нормализованному JSON внутри workspace, не содержимое файла. Не публикуйте секреты в репозитории, логах или артефактах. По умолчанию важные подсказки не останавливают job; ошибка ввода или проверки всегда останавливает. Пример и настройки приведены в английском разделе выше.

[Быстрый старт Docker Compose на VPS и проверенный комплект](https://motsell.com/ru/vps-docker?utm_source=github&utm_medium=repository&utm_campaign=compose_check_20261119&utm_content=readme_main_quick_start_ru#docker-quick-start). Уже есть работающий Compose-проект с PostgreSQL? На этой же странице можно оставить заявку на оценку переноса одного проекта. Пароли для оценки не нужны. [Посмотреть цены на VPS в Германии и Финляндии](https://motsell.com/ru/vps-docker?utm_source=github&utm_medium=repository&utm_campaign=compose_check_20261119&utm_content=readme_main_order_ru#order).

Переезжаете с Vercel? [Гайд по переносу Next.js на VPS](https://motsell.com/ru/guides/vps-dlya-saita?utm_source=github&utm_medium=repository&utm_campaign=vercel_migration_20261120&utm_content=compose_readme_ru) дополнительно разбирает управляемые сервисы, которые Compose не переносит автоматически.

## License / Лицензия

MIT. See [LICENSE](LICENSE).

