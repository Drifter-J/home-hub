// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { Sheet, SheetClose, SheetContent, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from './sheet'

afterEach(cleanup)

/** The app opens its sheets itself and hides the cross. This checks the parts it doesn't use yet. */
it('opens from its own button, and closes from the cross or a button inside', async () => {
  render(
    <Sheet>
      <SheetTrigger>Open</SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Details</SheetTitle>
        </SheetHeader>
        <SheetFooter>
          <SheetClose>Done</SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>,
  )
  for (const way of ['Close', 'Done']) {
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    expect(await screen.findByRole('dialog', { name: 'Details' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: way }))
    await expect.poll(() => screen.queryByRole('dialog')).toBeNull()
  }
})
