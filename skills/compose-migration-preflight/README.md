# Docker Compose migration preflight

Moving a Compose project to another directory can change which named volume it opens. For example, a project called `shop` may use `shop_data`, while the same YAML under `shop-new` may use `shop-new_data`. PostgreSQL can start successfully against an empty replacement volume.

This skill reviews two normalized Compose configurations before the move. See [SKILL.md](SKILL.md) for the full checklist and its limits. Remove credentials from local copies before sharing configuration with an agent. Matching volume names alone cannot prove that the database was restored.

You can also compare sanitized configurations with the [browser tool](https://motsell.com/tools/motsell-compose-check-en.html?utm_source=github&utm_medium=repository&utm_campaign=compose_check_20261119&utm_content=browser_tool). If the move is to a new VPS, the [disk sizing worksheet](https://motsell.com/en/vps-docker?utm_source=github&utm_medium=repository&utm_campaign=compose_check_20261119&utm_content=disk_fit_en#migration-disk-fit) helps account for database files, images, temporary restore space and backups. It works independently of the hosting provider.

## По-русски

При переносе Docker Compose может выбрать новый том из-за смены имени проекта, хотя сам YAML остался прежним. Приложение может запуститься с пустым томом, а данные останутся в старом.

Скилл помогает сравнить конфигурации старого и нового проекта. Перед передачей агенту уберите пароли и токены из локальных копий. После переноса отдельно проверьте восстановление данных.

[Сравнить конфигурации в браузере](https://motsell.com/tools/motsell-compose-check.html?utm_source=github&utm_medium=repository&utm_campaign=compose_check_20261119&utm_content=browser_tool) · [Рассчитать запас диска для переноса на VPS](https://motsell.com/ru/vps-docker?utm_source=github&utm_medium=repository&utm_campaign=compose_check_20261119&utm_content=disk_fit_ru#migration-disk-fit)

MOTSELL Engineering. [Source / исходный код (MIT)](https://github.com/motsell/compose-check).
