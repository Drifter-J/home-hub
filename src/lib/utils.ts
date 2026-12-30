import { createCn } from 'cn/config'

/** Joins class names, and lets a later one replace an earlier one that does the same job.
 *  It has to be told our own text sizes and shadows from `index.css`, or it takes `text-title`
 *  for a colour and drops it when a text colour follows. */
export const cn = createCn({
  extend: {
    theme: {
      text: ['wordmark', 'figure', 'title', 'sheet', 'summary', 'label', 'badge', 'tab'],
      shadow: ['float', 'sheet'],
    },
  },
})
