import { useEffect, useEffectEvent, useId } from "react";
import type { ChangeHandler, UseFormRegisterReturn } from "react-hook-form";
import { Button, Input, Select } from "../../components";
import { BRAZILIAN_STATES } from "./brazilianStates";
import { matchMunicipality } from "./municipalities";
import type { MunicipalitiesState } from "./useMunicipalities";

const STATE_OPTIONS = [
  { value: "", label: "Selecione o estado" },
  ...BRAZILIAN_STATES.map(({ code, name }) => ({ value: code, label: name })),
];

interface AddressBlockProps {
  addressLineRegistration: UseFormRegisterReturn;
  districtRegistration: UseFormRegisterReturn;
  zipCodeRegistration: UseFormRegisterReturn;
  cityRegistration: UseFormRegisterReturn;
  stateRegistration: UseFormRegisterReturn;
  /** The municipalities of the chosen state, from `useMunicipalities`. */
  municipalities: MunicipalitiesState;
  /** The current city, so a city the list does not hold can be dropped. */
  city: string;
  /**
   * Writes the city into the form, for changes the block makes itself. It
   * should mark the field dirty and drop its error, as typing would.
   */
  onCityChange: (city: string) => void;
  disabled?: boolean;
  errors?: {
    addressLine?: string;
    district?: string;
    zipCode?: string;
    city?: string;
    state?: string;
  };
}

function maskZipCode(value: string): string {
  return value
    .replace(/\D/g, "")
    .replace(/^(\d{5})(\d)/, "$1-$2")
    .slice(0, 9);
}

/**
 * Formats the typed value in place, so react-hook-form reads it back already
 * masked and the field stays uncontrolled.
 */
function withMask(
  registration: UseFormRegisterReturn,
  mask: (value: string) => string,
): UseFormRegisterReturn {
  const onChange: ChangeHandler = (event) => {
    event.target.value = mask(event.target.value);
    return registration.onChange(event);
  };

  return { ...registration, onChange };
}

export function AddressBlock({
  addressLineRegistration,
  districtRegistration,
  zipCodeRegistration,
  cityRegistration,
  stateRegistration,
  municipalities,
  city,
  onCityChange,
  disabled = false,
  errors = {},
}: AddressBlockProps) {
  const datalistId = useId();
  const { status, municipalities: list, retry } = municipalities;

  // A city belongs to one state, so it cannot survive a change of state.
  const onStateChange: ChangeHandler = async (event) => {
    await stateRegistration.onChange(event);
    onCityChange("");
  };

  // The datalist only suggests, so a typed spelling that differs from IBGE's
  // only in case or accents is replaced by IBGE's before it is validated.
  const onCityBlur: ChangeHandler = async (event) => {
    const match = matchMunicipality(event.target.value, list);
    if (match && match !== event.target.value) onCityChange(match);
    return cityRegistration.onBlur(event);
  };

  // A saved city is kept only when it is exactly an IBGE municipality of the
  // saved state; any other spelling is cleared for the user to choose again.
  const dropUnknownCity = useEffectEvent(() => {
    if (city && !list.includes(city)) onCityChange("");
  });

  useEffect(() => {
    if (status === "ready" && !disabled) dropUnknownCity();
  }, [status, list, disabled]);

  return (
    <div className="space-y-4">
      <Input
        size="sm"
        label="Logradouro"
        placeholder="Rua Dois, S/N"
        disabled={disabled}
        error={errors.addressLine}
        {...addressLineRegistration}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          size="sm"
          label="Bairro"
          placeholder="Bairro Jardim"
          disabled={disabled}
          error={errors.district}
          {...districtRegistration}
        />

        <Input
          size="sm"
          label="CEP"
          placeholder="00000-000"
          maxLength={9}
          disabled={disabled}
          error={errors.zipCode}
          {...withMask(zipCodeRegistration, maskZipCode)}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Select
          size="sm"
          label="Estado"
          options={STATE_OPTIONS}
          disabled={disabled}
          error={errors.state}
          {...stateRegistration}
          onChange={onStateChange}
        />

        <div>
          <Input
            size="sm"
            label="Cidade"
            placeholder={
              status === "idle" ? "Escolha o estado primeiro" : "Arapiraca"
            }
            list={datalistId}
            autoComplete="off"
            disabled={disabled || status !== "ready"}
            error={errors.city}
            {...cityRegistration}
            onBlur={onCityBlur}
          />
          <datalist id={datalistId}>
            {list.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </div>
      </div>

      {status === "error" && !disabled && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
        >
          <p>Não foi possível carregar as cidades deste estado.</p>
          <Button type="button" size="sm" variant="secondary" onClick={retry}>
            Tentar de novo
          </Button>
        </div>
      )}
    </div>
  );
}
