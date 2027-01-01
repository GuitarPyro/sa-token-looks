# Token Looks | Облики токенов

**RU** · Это мой небольшой модуль для Foundry VTT. Перед входом в таверну я могу одним нажатием сменить облик всей группы на повседневный. Если начнётся драка, так же быстро верну героям боевой вид.

Для каждого героя можно выбрать **«Повседневный»**, **«В броне»** или **«В броне с оружием»**. В D&D 5e игроки могут сделать это прямо с листа персонажа без макросов.

**EN** · Token Looks is a small personal project for Foundry VTT. When the party walks into a tavern, I can switch everyone to casual clothes in one click. If a fight breaks out, I can bring back the armor and weapons just as quickly.

Choose **Casual**, **Armored** or **Armed & Armored** for each character. In D&D 5e, players can do this right from their character sheet without macros.

[Русский](#ru) · [English](#en) · [Releases](https://github.com/GuitarPyro/sa-token-looks/releases) · [Changelog](CHANGELOG.md) · [MIT](LICENSE)

**Установка в Foundry · Foundry Manifest URL**

```text
https://github.com/GuitarPyro/sa-token-looks/releases/latest/download/module.json
```

<details>
<summary><strong>Русский · Как работают «Облики токенов»</strong></summary>

<a name="ru"></a>

### Что видит мастер

Выделите токен и нажмите **рубашку** слева, в инструментах токенов. Нажмите на нужный облик. Галочка показывает, какой из трёх сейчас выбран.

<img src="docs/screenshots/ru/party.png" width="342" alt="Вся группа. Два героя в броне, третий в облике волка под защитой превращения">
<img src="docs/screenshots/ru/player.png" width="342" alt="Окно игрока. Выбран облик «В броне с оружием»">

*Слева панель мастера, справа окно игрока. На скриншотах тестовые персонажи и стандартные значки Foundry.*

| Вкладка | Чьи токены меняются |
| --- | --- |
| **Выделенные** | Только выделенные на карте токены с настроенными обликами. |
| **Вся группа** | Все токены участников группы на текущей сцене, включая копии одного героя. |

У каждого героя свои картинки. Если у двух обликов один файл, галочка всё равно переходит на выбранную кнопку.

**Для быстрого доступа** перетащите облик на свободную ячейку панели макросов. Например, перетащите «В броне с оружием» со вкладки «Вся группа». Кнопка запомнит облик и вкладку. При нажатии она применит этот облик ко всем участникам группы на текущей сцене.

### Установка и настройка

1. В меню настройки Foundry откройте **Дополнительные модули → Установить модуль**. Вставьте ссылку на `module.json` из начала страницы в поле **Manifest URL** и нажмите **Установить**.
2. Откройте мир и включите **Token Looks | Облики токенов** в управлении модулями. Другие модули для работы не нужны.
3. Откройте панель с рубашкой. Нажмите **Настроить** рядом с героем или на шестерёнку, если уже выбирали картинки.
4. Укажите файлы для трёх обликов. Для «Повседневного» модуль предложит текущее изображение. Для «В броне» и «В броне с оружием» выберите свои файлы.
5. Отметьте **Менять облик вместе со всей группой**, если герой участвует в общей смене. Нажмите **Сохранить**, затем выберите облик в панели.

**Установка вручную.** Скачайте [sa-token-looks.zip](https://github.com/GuitarPyro/sa-token-looks/releases/latest/download/sa-token-looks.zip), распакуйте в `Data/modules/sa-token-looks` и перезапустите Foundry. Файл `module.json` должен лежать прямо в этой папке.

<img src="docs/screenshots/ru/editor.png" width="370" alt="Настройка трёх изображений, участия в группе и особенности для игрока">

Файлы выбирает мастер. Удобно брать прозрачные PNG или WebP одинакового размера с героем в одной и той же точке кадра. Пути сохраняются у персонажа. Если файл недоступен, модуль отменит смену до обновления токенов.

### Как дать игроку выбор в D&D 5e

В настройках обликов отметьте **Выдать особенность «Смена облика»** и сохраните. Игрок открывает **Особенности** в листе, нажимает на значок особенности «Смена облика» и выбирает картинку. Если на сцене несколько копий героя, сначала нужно выделить одну. Чтобы убрать особенность, снимите флажок и сохраните.

Игроку нужны права **Владелец** на героя и возможность обновлять его токен. Можно оставить отключёнными скриптовые макросы и «Настройку токена». Если в профиле игрока назначен персонаж, выбор доступен только для него. Скрытые токены игроку недоступны.

Язык окон зависит от языка Foundry у каждого пользователя. Названия созданных особенностей и макросов сохраняются на языке мастера на момент создания.

### Полиморф и дикая форма

Друид превратился в волка, а мастер выбрал «Повседневный» для всей группы. Волк останется волком. Щит рядом с героем показывает, что его облик защищён. После возвращения в обычную форму D&D 5e восстановит прежнее изображение. Пропущенная команда потом не сработает.

Модуль распознаёт штатные превращения D&D 5e. Если сторонний эффект просто подменяет картинку, защита может его пропустить.

Смена облика затрагивает только изображение токена на текущей сцене. Для динамического кольца с отдельным изображением меняется это изображение. Портрет, прототип токена, экипировка и класс доспеха остаются прежними. Действие не расходуется.

### Где тестировалось и что поддерживается

| Условия | Что проверено |
| --- | --- |
| В игровом мире | Windows, Foundry VTT **13.351**, D&D 5e **5.3.1**. На русской версии **1.2.1** проверяли смену облика за мастера и за игрока. |
| На стенде | **1.3.0** на тех же версиях Foundry и D&D 5e. Проверили русский и английский интерфейсы, запуск особенности, смену облика всей группы и галочку при переключении между обликами с одинаковыми картинками. Для проверки превращений использовали тестовые токены. Сцену и пользователей имитировали. |
| Теоретическая совместимость | Минимум **Foundry 13**. Панель мастера может работать на других сборках 13 и в других системах. Особенность игрока и защита превращений рассчитаны на D&D 5e. Foundry 14 и новее в игре не проверялись. |

</details>

<details>
<summary><strong>English · How Token Looks works</strong></summary>

<a name="en"></a>

### What the GM sees

Select a token and click the **shirt** icon in the token controls on the left. Click any look to switch straight to it. A check mark shows the current choice.

<img src="docs/screenshots/en/party.png" width="342" alt="Entire party with two armored characters and a third protected in wolf form">
<img src="docs/screenshots/en/player.png" width="342" alt="Player window with Armed and Armored selected">

*GM panel on the left, player window on the right. All screenshots use sample characters and standard Foundry icons.*

| Tab | Which tokens change |
| --- | --- |
| **Selected** | Only the selected tokens with configured looks. |
| **Entire Party** | Every token on the current scene whose character the GM included in the party. This includes multiple copies of the same character. |

Each character has their own artwork. If two looks share an image, the check mark still moves to the one you picked.

**For quick access**, drag a look to an empty hotbar slot. For example, drag **Armed & Armored** from **Entire Party** to give the whole party a combat look in one click. The shortcut remembers the look and tab. It checks which tokens are on the scene each time you use it.

### Installation and setup

1. On the Foundry Setup screen, open **Add-on Modules → Install Module**. Paste the `module.json` link at the top of this page into **Manifest URL** and click **Install**.
2. Open your world and enable **Token Looks | Облики токенов** under **Manage Modules**. No other modules are required.
3. Open the shirt panel. Click **Configure** next to a character or use the gear icon to edit existing looks.
4. Choose files for all three looks. **Casual** starts with the current token image. Choose your own files for **Armored** and **Armed & Armored**.
5. Check **Include this character in party changes** if you want the character to follow party commands. Click **Save**, then pick a look in the panel.

**Manual installation.** Download [sa-token-looks.zip](https://github.com/GuitarPyro/sa-token-looks/releases/latest/download/sa-token-looks.zip), extract it into `Data/modules/sa-token-looks` and restart Foundry. Make sure `module.json` is directly inside that folder.

<img src="docs/screenshots/en/editor.png" width="370" alt="Three image fields, party membership and the player feature setting">

The GM supplies the artwork. Transparent PNG or WebP files work well if the character sits in the same position in each image. File paths are saved on the actor. If a file fails to load, the module cancels the change before updating any tokens.

### Giving players a choice in D&D 5e

Check **Grant the Change Appearance feature** and save. The player opens **Features** on their character sheet, clicks the **Change Appearance** icon and picks an image. If there are multiple copies of the character on the scene, select one first. To remove the feature, uncheck the box and save.

Players need **Owner** access to the character and permission to update its token. Script macros and **Configure Token** can stay disabled. If a player has an assigned character, they can only use the feature for that character. Hidden tokens are unavailable to players.

Each user sees the panels in their Foundry interface language. Features and hotbar macros keep the names they had when the GM created them.

### Polymorph and Wild Shape

A druid turns into a wolf. The GM switches the entire party to **Casual**. The druid stays a wolf, with a shield icon in the panel. When the transformation ends, D&D 5e restores the previous appearance. Skipped changes never queue up.

Token Looks recognizes built-in D&D 5e transformations. Third-party effects that only replace the image can go undetected.

A look changes only the token on the current scene. For dynamic rings with a separate subject image, the module changes that image. The portrait, prototype token, equipment and Armor Class stay the same. Changing looks costs no action.

### Testing and compatibility

| Environment | Coverage |
| --- | --- |
| In a live world | Windows, Foundry VTT **13.351**, D&D 5e **5.3.1**. The Russian **1.2.1** build was tested as both GM and player. |
| Test environment | **1.3.0** with the same Foundry and D&D 5e versions. Tested both languages, the player feature, party changes, shared images and the check mark when switching back. Transformation tests used sample tokens. Scenes and users were simulated. |
| Expected compatibility | Minimum **Foundry 13**. The GM panel may work on other v13 builds and in other systems. The player feature and transformation protection are specific to D&D 5e. Foundry 14 and later have not been tested in play. |

</details>
