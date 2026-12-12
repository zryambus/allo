import { useEffect, useRef, useState } from 'react';
import { SESSION_MINUTES, ladderSizes, type Settings } from './settings';
import type { Progress } from '../progress';
import { pack } from '../../content';
import styles from './parent.module.css';

export interface ParentPanelProps {
  settings: Settings;
  progress: Progress;
  onSettings: (settings: Settings) => void;
  onClose: () => void;
  onReset: () => void;
  onNewSession: () => void;
}

const ladders = [
  {
    field: 'dialingStep',
    label: 'Длина номера',
    steps: pack.ladders.dialing.map((_, index) => index),
    format: (index: number) => {
      const { length, hint } = pack.ladders.dialing[index]!;
      const digits = `${length} ${length === 1 ? 'цифра' : length < 5 ? 'цифры' : 'цифр'}`;
      return hint === 'afterPause' ? `${digits}, подсказка после паузы` : digits;
    },
  },
  {
    field: 'readingStep',
    label: 'Буквы',
    steps: Array.from({ length: ladderSizes.reading }, (_, index) => index),
    format: (step: number) => `Ступень ${step + 1}`,
  },
  {
    field: 'incomingStep',
    label: 'Кто звонит?',
    steps: Array.from({ length: ladderSizes.incoming }, (_, index) => index),
    format: (step: number) => (step === 0 ? 'Образец голосом' : 'Нажимать слоги'),
  },
] as const;

export function ParentPanel({ settings, progress, onSettings, onClose, onReset, onNewSession }: ParentPanelProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  const update = (patch: Partial<Settings>) => onSettings({ ...settings, ...patch });

  useEffect(() => {
    closeButton.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  return (
    <main className={styles.panel} aria-labelledby="parent-title">
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Настройки телефона</p>
          <h1 id="parent-title">Для взрослых</h1>
        </div>
        <button
          ref={closeButton}
          type="button"
          className={styles.close}
          onClick={onClose}
          aria-label="Закрыть настройки"
        >
          Закрыть
        </button>
      </header>

      <div className={styles.sections}>
        <section className={styles.section} aria-labelledby="modes-title">
          <h2 id="modes-title">Режимы игры</h2>
          <div className={styles.toggleList}>
            <label className={styles.toggle}>
              <span>Позвони по номеру</span>
              <input
                type="checkbox"
                checked={settings.digits}
                disabled={!settings.letters}
                onChange={(event) => {
                  if (settings.letters || event.target.checked) update({ digits: event.target.checked });
                }}
              />
            </label>
            <label className={styles.toggle}>
              <span>Буквенный телефон</span>
              <input
                type="checkbox"
                checked={settings.letters}
                disabled={!settings.digits}
                onChange={(event) => {
                  if (settings.digits || event.target.checked) update({ letters: event.target.checked });
                }}
              />
            </label>
            <label className={styles.toggle}>
              <span>Входящие звонки</span>
              <input
                type="checkbox"
                checked={settings.incoming}
                onChange={(event) => update({ incoming: event.target.checked })}
              />
            </label>
          </div>
          {(!settings.digits || !settings.letters) && (
            <p className={styles.note}>Включите второй режим, чтобы отключить этот.</p>
          )}
        </section>

        <section className={styles.section} aria-labelledby="steps-title">
          <h2 id="steps-title">Ступени обучения</h2>
          <div className={styles.selectList}>
            {ladders.map(({ field, label, steps, format }) => {
              const selected = settings[field];
              return (
                <label key={field} className={styles.field}>
                  <span>{label}</span>
                  <select
                    value={selected === null ? 'auto' : String(selected)}
                    onChange={(event) =>
                      update({ [field]: event.target.value === 'auto' ? null : Number(event.target.value) })
                    }
                  >
                    <option value="auto">Автоматически</option>
                    {steps.map((step, index) => (
                      <option key={index} value={index}>
                        {format(step)}
                      </option>
                    ))}
                  </select>
                </label>
              );
            })}
          </div>
        </section>

        <section className={styles.section} aria-labelledby="sound-title">
          <h2 id="sound-title">Звук и длительность</h2>
          <label className={styles.field}>
            <span>
              Громкость <output>{Math.round(settings.volume * 100)}%</output>
            </span>
            <input
              className={styles.range}
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.volume}
              onChange={(event) => update({ volume: Number(event.target.value) })}
              aria-label="Громкость"
            />
          </label>
          <label className={styles.field}>
            <span>Лимит игры</span>
            <select
              value={settings.minutes ?? 'none'}
              onChange={(event) =>
                update({
                  minutes: event.target.value === 'none' ? null : (Number(event.target.value) as Settings['minutes']),
                })
              }
            >
              <option value="none">Без ограничения</option>
              {SESSION_MINUTES.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {minutes} минут
                </option>
              ))}
            </select>
          </label>
        </section>

        <section className={styles.section} aria-labelledby="stats-title">
          <h2 id="stats-title">Слоги</h2>
          {Object.keys(progress.syllables).length ? (
            <div className={styles.statsTable} role="table" aria-label="Статистика по слогам">
              <div className={styles.statsRow} role="row">
                <span role="columnheader">Слог</span>
                <span role="columnheader">Ребёнок</span>
                <span role="columnheader">Авто</span>
                <span role="columnheader">Подсказки</span>
              </div>
              {Object.entries(progress.syllables)
                .sort(([a], [b]) => a.localeCompare(b, 'ru'))
                .map(([syllable, stats]) => (
                  <div className={styles.statsRow} role="row" key={syllable}>
                    <strong role="cell">{syllable}</strong>
                    <span role="cell">{stats.merged}</span>
                    <span role="cell">{stats.automatic}</span>
                    <span role="cell">{stats.hints}</span>
                  </div>
                ))}
            </div>
          ) : (
            <p className={styles.note}>Статистика появится по мере игры.</p>
          )}
        </section>

        <section className={styles.section} aria-labelledby="device-title">
          <h2 id="device-title">Запуск и защита</h2>
          <details>
            <summary>Добавить игру на экран телефона</summary>
            <h3>iPhone</h3>
            <ol>
              <li>Откройте игру в Safari и нажмите «Поделиться».</li>
              <li>Выберите «На экран “Домой”», включите «Открыть как веб-приложение» и нажмите «Добавить».</li>
            </ol>
            <h3>Android</h3>
            <ol>
              <li>Откройте игру в Chrome и нажмите меню с тремя точками.</li>
              <li>
                В меню нажмите «Установить и создать ярлык», затем «Установить». В старых версиях выберите «Добавить на
                главный экран».
              </li>
            </ol>
          </details>
          <details>
            <summary>Ограничить телефон игрой</summary>
            <h3>iPhone — «Гид-доступ»</h3>
            <ol>
              <li>В настройках откройте «Универсальный доступ» → «Гид-доступ» и задайте код-пароль.</li>
              <li>Запустите игру и трижды нажмите боковую кнопку, затем нажмите «Начать».</li>
            </ol>
            <h3>Android — закрепление экрана</h3>
            <ol>
              <li>В настройках безопасности включите «Закрепление приложения».</li>
              <li>Откройте игру в недавних приложениях и закрепите её.</li>
            </ol>
          </details>
          <p className={styles.sourceLinks}>
            <a href="https://support.apple.com/ru-ru/guide/iphone/iph42ab2f3a7/ios" target="_blank" rel="noreferrer">
              Инструкция Apple по добавлению на экран
            </a>
            <a href="https://support.apple.com/ru-ru/111795" target="_blank" rel="noreferrer">
              Инструкция Apple по «Гид-доступу»
            </a>
            <a
              href="https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&amp;hl=ru"
              target="_blank"
              rel="noreferrer"
            >
              Установка веб-приложения на Android
            </a>
            <a href="https://support.google.com/android/answer/9455138?hl=ru" target="_blank" rel="noreferrer">
              Закрепление экрана на Android
            </a>
          </p>
        </section>

        <section className={styles.section} aria-labelledby="data-title">
          <h2 id="data-title">Прогресс</h2>
          <button type="button" className={styles.secondary} onClick={onNewSession}>
            Начать новую сессию
          </button>
          {resetDone && (
            <p className={styles.success} role="status">
              Прогресс и статистика сброшены.
            </p>
          )}
          {confirmReset ? (
            <div className={styles.confirm} role="group" aria-label="Подтверждение сброса">
              <p>Удалить весь прогресс и статистику?</p>
              <button
                type="button"
                className={styles.danger}
                onClick={() => {
                  setConfirmReset(false);
                  setResetDone(true);
                  onReset();
                }}
              >
                Сбросить всё
              </button>
              <button type="button" className={styles.secondary} onClick={() => setConfirmReset(false)}>
                Отмена
              </button>
            </div>
          ) : (
            <button type="button" className={styles.danger} onClick={() => setConfirmReset(true)}>
              Сбросить прогресс
            </button>
          )}
        </section>
      </div>
    </main>
  );
}
