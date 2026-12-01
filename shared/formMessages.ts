// Copiado de Ordizia_Rugby/utils/formMessages.ts sin cambios de texto.
import type { Language } from './localizedText';

const messages = {
  es: {
    send: 'Enviar solicitud', sending: 'Enviando…', consent: 'He leído y acepto la', privacy: 'Política de Privacidad',
    consentEnd: 'y el tratamiento de mis datos para gestionar esta solicitud.',
    contactIntro: 'Envía tu consulta y el club te responderá por email.',
    contactSuccess: 'Mensaje enviado al club. Gracias por contactar con nosotros.',
    error: 'No se ha podido confirmar el envío. Tus datos se conservan. Inténtalo de nuevo o contacta con el club.',
    pending: 'El envío anterior está pendiente de confirmación. No repitas la solicitud; contacta con el club si no recibes respuesta.',
    rate: 'Has enviado varias solicitudes. Espera una hora antes de volver a intentarlo.',
    invalid: 'Revisa los campos del formulario y acepta la política de privacidad.',
    dni: 'Introduce un DNI o NIE válido, incluida su letra.', birthDate: 'Introduce una fecha de nacimiento válida.',
    iban: 'Introduce un IBAN español válido (ES y 22 números).', phone: 'Introduce un teléfono válido, con al menos 9 dígitos.',
    transfer: 'Realiza la transferencia y envía el justificante a bazkideak@ordiziarugby.eus. La solicitud no realiza ningún cobro.',
    direct: 'El club tramitará la domiciliación y confirmará tu alta. Enviar la solicitud no realiza un cargo inmediato.',
    ibanHint: 'Cuenta española (ES). El club la utilizará para tramitar la cuota.',
  },
  eu: {
    send: 'Bidali eskaera', sending: 'Bidaltzen…', consent: 'Irakurri eta onartzen ditut', privacy: 'Pribatutasun Politika',
    consentEnd: 'eta nire datuen tratamendua eskaera hau kudeatzeko.',
    contactIntro: 'Bidali zure kontsulta eta klubak emailez erantzungo dizu.',
    contactSuccess: 'Mezua klubari bidali zaio. Eskerrik asko gurekin harremanetan jartzeagatik.',
    error: 'Ezin izan da bidalketa baieztatu. Zure datuak mantendu dira. Saiatu berriro edo jarri klubarekin harremanetan.',
    pending: 'Aurreko bidalketa baieztatzeko zain dago. Ez errepikatu eskaera; erantzunik ez baduzu, jarri klubarekin harremanetan.',
    rate: 'Hainbat eskaera bidali dituzu. Itxaron ordubete berriro saiatu aurretik.',
    invalid: 'Berrikusi inprimakiko eremuak eta onartu pribatutasun politika.',
    dni: 'Sartu baliozko NAN edo AIZ bat, letra barne.', birthDate: 'Sartu baliozko jaiotze-data.',
    iban: 'Sartu baliozko Espainiako IBAN bat (ES eta 22 zenbaki).', phone: 'Sartu baliozko telefono bat, gutxienez 9 digitukoa.',
    transfer: 'Egin transferentzia eta bidali ordainagiria bazkideak@ordiziarugby.eus helbidera. Eskaerak ez du kobrantzarik egiten.',
    direct: 'Klubak helbideratzea tramitatuko du eta alta baieztatuko du. Eskaera bidaltzeak ez du berehalako kobrantzarik egiten.',
    ibanHint: 'Espainiako kontua (ES). Klubak kuota tramitatzeko erabiliko du.',
  },
  en: {
    send: 'Send application', sending: 'Sending…', consent: 'I have read and accept the', privacy: 'Privacy Policy',
    consentEnd: 'and the processing of my data to manage this request.',
    contactIntro: 'Send your enquiry and the club will reply by email.',
    contactSuccess: 'Your message has been sent to the club. Thank you for contacting us.',
    error: 'Sending could not be confirmed. Your details have been kept. Try again or contact the club.',
    pending: 'Your previous submission is awaiting confirmation. Do not submit it again; contact the club if you receive no reply.',
    rate: 'You have sent several requests. Please wait an hour before trying again.',
    invalid: 'Check the form fields and accept the privacy policy.',
    dni: 'Enter a valid Spanish DNI or NIE, including its letter.', birthDate: 'Enter a valid date of birth.',
    iban: 'Enter a valid Spanish IBAN (ES followed by 22 digits).', phone: 'Enter a valid phone number with at least 9 digits.',
    transfer: 'Make the bank transfer and email the receipt to bazkideak@ordiziarugby.eus. This application does not take payment.',
    direct: 'The club will arrange the direct debit and confirm your membership. Submitting does not charge your account immediately.',
    ibanHint: 'Spanish account (ES). The club will use it to arrange the membership fee.',
  },
};
export const formMessages = (language: Language) => messages[language];
export function formErrorMessage(error: unknown, language: Language): string {
  const copy = messages[language];
  const value = error as { code?: string; field?: string };
  if (value?.field && ['dni','birthDate','iban','phone'].includes(value.field)) return copy[value.field as 'dni' | 'birthDate' | 'iban' | 'phone'];
  if (value?.code === 'invalid' || value?.field) return copy.invalid;
  if (value?.code === 'rate_limited') return copy.rate;
  if (value?.code === 'pending') return copy.pending;
  return copy.error;
}
