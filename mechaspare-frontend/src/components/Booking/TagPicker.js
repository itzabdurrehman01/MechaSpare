// src/components/Booking/TagPicker.js — a few words to go with the stars.
import React from 'react';
import { tagsFor } from '../../config/ratingTags';
import { useT } from '../../i18n';
import './RequestExtras.scss';

const TagPicker = ({ lists, stars, value, onChange }) => {
  const t = useT();
  const tags = tagsFor(lists, stars);
  if (!tags.length) return null;
  return (
    <fieldset className="tag-pick" aria-label={t(stars >= 4 ? 'What went well?' : 'What could be better?')}>
      {tags.map((tag) => {
        const on = value.includes(tag);
        return <button type="button" key={tag} className={`chip ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== tag) : [...value, tag])}>{t(tag)}</button>;
      })}
    </fieldset>
  );
};

/** Only the words that fit the stars given, after changing one's mind. */
export const fitting = (lists, stars, value) => value.filter((x) => tagsFor(lists, stars).includes(x));

export default TagPicker;
