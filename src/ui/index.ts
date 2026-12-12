// Публичный API UI-кита. Компоненты чисто презентационные: состояние и звук — в src/app и src/audio.
export { usePress } from './usePress';
export { Key, type KeyProps, type KeyState } from './keypad/Key';
export { Keypad, type KeypadProps } from './keypad/Keypad';
export { DIGIT_LAYOUT } from './keypad/layouts';
export { NumberDisplay, type NumberDisplayProps } from './keypad/NumberDisplay';
export { Character, type CharacterProps } from './character/Character';
export { SPECIES, MOODS, SPECIES_NAMES, type Species, type Mood } from './character/species';
export { ContactCard, type ContactCardProps } from './contact/ContactCard';
export { ContactGrid } from './contact/ContactGrid';
export { CallButton, type CallButtonProps } from './phone/CallButton';
export { HandsetIcon } from './phone/HandsetIcon';
export { Battery, type BatteryProps } from './phone/Battery';
export { PhoneFrame, type PhoneFrameProps } from './phone/PhoneFrame';
export { OutgoingCallScreen, type OutgoingCallScreenProps } from './screens/OutgoingCallScreen';
export { IncomingCallScreen, type IncomingCallScreenProps } from './screens/IncomingCallScreen';
export { InCallScreen, type InCallScreenProps } from './screens/InCallScreen';
export { ModeSwitch, type ModeSwitchProps } from './phone/ModeSwitch';
export { BlendWord, type BlendWordProps } from './blend/BlendWord';
