/** Touch feedback, kept for moments that earn it: a choice made, a piece set down, a picture finished. Silent where the phone has none. */
function buzz(pattern: number | number[]) {
  try {
    // the browser refuses (noisily) until the person has touched the page
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(pattern)
  } catch {
    /* some browsers refuse outside a gesture; feedback is never worth an error */
  }
}

export const hapticTick = () => buzz(6)
export const hapticLand = () => buzz(12)
export const hapticSuccess = () => buzz([10, 50, 18])
