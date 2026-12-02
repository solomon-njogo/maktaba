# Maktaba

Solomon Njogo's record of his physical books and where each one sits in his reading pipeline.

## Language

**Book**:
A physical volume Solomon tracks, whether it is on the shelf, Borrowed, or not yet acquired. Each one has an ISBN.
_Avoid_: Ebook, file

**ISBN**:
The identifier of a book. A volume with no ISBN is not tracked.
_Avoid_: Barcode

**Status**:
The pipeline state of a book: Reading, Done, TBR, or Wishlist.
_Avoid_: Progress, percent complete

**Reading**:
The status of a book that has been started and not finished.
_Avoid_: Resume, reading position, reading goal, bookmark

**Shelf**:
The books Solomon owns. A book is on the shelf when its status is not Wishlist. A borrowed book stays on the shelf.
_Avoid_: Book collection, holdings

**Wishlist**:
A book Solomon plans to acquire and does not yet own. It is not on the shelf. Stored status value remains `To-Buy` for Airtable compatibility.
_Avoid_: To-Buy (in UI copy)

**Borrowed**:
A book that is out of Solomon's possession and still his. Borrowed is not a status.
_Avoid_: Loan, lent
