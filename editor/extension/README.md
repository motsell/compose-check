# MOTSELL Compose Check

Moving a Compose project? A changed project name can make Compose select a
new, empty volume even when your application configuration looks familiar.

Compare the normalized JSON from the source and destination in your editor
before switching over. The extension points out changes worth checking:
volume and network names, mount sources, images, ports, environment-variable
names and related configuration.

## Install the manual preview

Download `motsell-compose-check-0.1.0.vsix` from the
[GitHub editor release](https://github.com/motsell/compose-check/releases/tag/editor-v0.1.0)
and compare its SHA-256 with the checksum in the release notes. In a local
VS Code desktop window, open Extensions, choose **Install from VSIX...**
and select the file. Only proceed if you trust the publisher and the
[reviewed source](https://github.com/motsell/compose-check/tree/editor-v0.1.0/editor/extension).

This is a manual preview, not a Visual Studio Marketplace or Open VSX
listing. It was tested in VS Code 1.148.0 on macOS ARM64; other platforms
and editor versions have not been tested. VS Code disables automatic
updates for manually installed VSIX extensions by default. Check future
releases yourself.

## Use

1. Prepare a normalized JSON export from each project. In a controlled
   terminal, run `docker compose config --format json` yourself and save the
   output separately for each side. Treat these exports as confidential;
   they can contain resolved credentials. Do not commit or share them.
2. In a local VS Code window, open the Command Palette and choose
   **MOTSELL: Compare Compose JSON**.
3. Select the source JSON, then the destination JSON.

Open **Output → MOTSELL Compose Check** to see the results. Items refer to
services and mappings by ordinal number in each export, not by name.
The order is source → destination.

Each file must be a regular UTF-8 JSON file, at most 250,000 bytes,
selected through a local desktop window. The selected file itself cannot
be a symbolic link. Folders, remote file URI authorities, remote editor
windows and virtual filesystem URIs are not supported. The extension
does not detect network-mounted volumes or symbolic links in parent
directories. It does not run Docker.

## What the comparison can tell you

For example, if the source and destination have different concrete volume
names, you will get a review item about checking the volume mapping and
data before switching.

This does not check whether a backup restores, whether credentials work,
or whether an application starts. Equal names do not move data. The tool
does not compare environment-variable values or every service parameter.
Even a report with no differences requires a separate restore check.

## Privacy

The extension reads only the two files selected for this command. It does
not scan your workspace, initiate network requests, run commands, collect
telemetry or create its own report file. The operating system may read a
network-mounted volume if you select a file on one. The report contains
counts, ordinal positions and fixed guidance—not filenames, JSON contents,
service names or credentials. The editor manages Output logs and has its
own privacy settings.

This uses the MIT-licensed [Compose Check 0.2.0 comparison engine](https://github.com/motsell/compose-check/releases/tag/v0.2.0).

The [Compose migration lab](https://github.com/motsell/compose-migration-lab)
has a separate hands-on PostgreSQL restore exercise. If you're planning a
new self-managed Linux VPS, see the [MOTSELL Docker VPS guide](https://motsell.com/en/vps-docker?utm_source=github&utm_medium=repository&utm_campaign=compose_check_20261119&utm_content=editor_readme_en).
These are optional documentation links; the extension never opens them.

## По-русски

Это предварительная версия с ручной установкой. Скачайте VSIX из
[релиза GitHub](https://github.com/motsell/compose-check/releases/tag/editor-v0.1.0),
сверьте SHA-256 и выберите **Install from VSIX...** в меню Extensions.
Проверено в VS Code 1.148.0 на macOS ARM64. Расширения из VSIX по умолчанию
не обновляются автоматически; устанавливайте новые версии вручную.

Сравните два нормализованных JSON-файла Docker Compose перед переносом:
исходный и новый. Команда **MOTSELL: Compare Compose JSON** открывает два
диалога выбора файлов. Результат — в панели Output, MOTSELL Compose Check.
Если интерфейс редактора на русском, подсказки тоже будут на русском.

Размер каждого файла — до 250 000 байт. Расширение работает в локальном
окне редактора, не запускает Docker и само не выполняет сетевых запросов.
ОС может обращаться к подключённому сетевому диску. Сравнение не подтверждает
восстановление базы или томов; проверяйте резервные копии отдельно.
