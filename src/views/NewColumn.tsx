import { useRef, useState } from 'react';
import { Button, TextInput } from '../ui/controls';

/** Names a new column. `onAdd` says false when the text is no name. */
export function NewColumn({ onAdd }: { onAdd: (name: string) => boolean }) {
  const [name, setName] = useState(''),
    el = useRef<HTMLInputElement>(null);
  const add = () => {
    if (!onAdd(name)) el.current!.focus();
  };
  return (
    <div className="line">
      <TextInput
        id="f-column"
        ref={el}
        autoFocus
        value={name}
        placeholder="Field name, such as status"
        aria-label="New field name"
        onText={setName}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          add();
        }}
      />
      <Button look="fill" onClick={add}>
        Add field
      </Button>
    </div>
  );
}
