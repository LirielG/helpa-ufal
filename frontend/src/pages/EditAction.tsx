import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import {
  Button,
  DatePicker,
  Input,
  Select,
  Textarea,
  TimeInput,
} from "../components";
import { PageBackground } from "@/components/PageBackground";
import { LoadingStatus } from "@/components/LoadingStatus";
import { Skeleton } from "@/components/Skeleton";
import { ConfirmFormatModal } from "../features/action-edit/components";
import { AddressBlock } from "../features/address/AddressBlock";
import { resolveCity } from "../features/address/municipalities";
import { useMunicipalities } from "../features/address/useMunicipalities";
import {
  ACTION_CAMPUS_OPTIONS,
  ACTION_FORMAT_OPTIONS,
  ACTION_TYPE_OPTIONS,
} from "../features/dashboard/constants";
import {
  actionEditSchemaFor,
  type ActionEditSchemaType,
  type SavedAction,
} from "../features/action-edit/validators";
import { normalizeActionUrl } from "../validators/activity";
import { getActionById } from "../features/action-detail/services";
import {
  ACTION_UPDATE_ERROR_MESSAGE,
  handleActionApiErrors,
} from "../features/action-edit/handleApiErrors";
import { updateAction } from "../features/action-edit/services";
import type {
  ActionAddressPayload,
  UpdateActionPayload,
} from "../features/action-edit/types";
import { toInputDate, toInputTime } from "../utils";
import { fetchAreaSuggestions } from "../features/dashboard/services";
import { useAuthStore } from "../stores/authStore";
import { useIsMounted } from "../hooks/useIsMounted";
import { deleteActivity } from "../features/profile/services";
import { DeleteActionModal } from "../features/profile/components/cards/DeleteActionModal";
import {
  ACTIVITY_REMOVED_MESSAGE,
  ApiError,
  isActivityRemoved,
} from "../services/apiError";
import { toast } from "react-toastify";
import { PageTitle } from "../components/PageTitle";

const EMPTY_ADDRESS = {
  addressLine: "",
  district: "",
  city: "",
  state: "",
  zipCode: "",
};

function toAddressPayload(
  address: ActionEditSchemaType["address"],
): ActionAddressPayload {
  return {
    addressLine: address?.addressLine ?? "",
    district: address?.district ?? "",
    city: address?.city ?? "",
    // An action saved before this screen existed may hold a lowercase state,
    // and the API only takes the uppercase abbreviation.
    state: (address?.state ?? "").toUpperCase(),
    zipCode: (address?.zipCode ?? "").replace(/\D/g, ""),
  };
}

export function EditAction() {
  const { id } = useParams<{ id: string }>();

  // A route change from one action's edit to another's keeps this element
  // mounted. The key remounts the form so nothing from the previous action
  // (its values, a load error, the "Salvar" button) survives until the new
  // one loads; otherwise a save in between would patch the new action with
  // the old one's edits.
  return (
    <>
      <PageTitle title="Editar ação" />
      <EditActionForm key={id} id={id} />
    </>
  );
}

/**
 * Reports a save that failed after the form unmounted. The mapping is the
 * form's, but field errors have no field left to sit under, so they collapse
 * into the generic message.
 */
function toastLateSaveError(error: unknown) {
  let message: string | null = null;
  let hasFieldError = false;

  handleActionApiErrors(
    error,
    () => {
      hasFieldError = true;
    },
    (generalMessage) => {
      message = generalMessage;
    },
  );

  if (message) {
    toast.error(message);
  } else if (hasFieldError) {
    toast.error(ACTION_UPDATE_ERROR_MESSAGE);
  }
}

function EditActionForm({ id }: { id: string | undefined }) {
  const navigate = useNavigate();

  const user = useAuthStore((state) => state.user);
  const [actionAuthorId, setActionAuthorId] = useState<string | null>(null);
  const [savedAction, setSavedAction] = useState<SavedAction>({
    title: "",
    description: "",
    url: "",
    format: undefined,
  });

  const [isLoadingAction, setIsLoadingAction] = useState(Boolean(id));
  const [loadError, setLoadError] = useState<"notFound" | "connection" | null>(
    null,
  );
  const [loadAttempt, setLoadAttempt] = useState(0);
  const notFound = !id || loadError === "notFound";

  const [areaSuggestions, setAreaSuggestions] = useState<string[]>([]);

  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [pendingData, setPendingData] = useState<ActionEditSchemaType | null>(
    null,
  );
  const [isConfirming, setIsConfirming] = useState(false);

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [generalError, setGeneralError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    clearErrors,
    setValue,
    control,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm({
    resolver: zodResolver(actionEditSchemaFor(savedAction)),
    mode: "onSubmit",
  });

  const currentFormat = useWatch({ control, name: "format" });
  const addressState = useWatch({ control, name: "address.state" }) ?? "";
  const addressCity = useWatch({ control, name: "address.city" }) ?? "";
  const municipalities = useMunicipalities(addressState);

  // A save or deletion keeps running after the user leaves the screen: the
  // server already has it, and aborting would only hide the outcome. Once the
  // form is gone the result must not drag the user back: a deletion or an
  // error arrives as a toast, and a successful save, which has no toast on
  // screen either, arrives silently.
  const isScreenMounted = useIsMounted();

  // A removed action accepts no edit, so a form for it would only lead to
  // another 410; the detail shows the author why, and anyone else that it
  // was removed.
  const leaveRemovedAction = useCallback(() => {
    toast.error(ACTIVITY_REMOVED_MESSAGE);
    if (isScreenMounted()) navigate(`/activity/${id}`, { replace: true });
  }, [id, isScreenMounted, navigate]);

  useEffect(() => {
    let isMounted = true;
    fetchAreaSuggestions().then((suggestions) => {
      if (isMounted) setAreaSuggestions(suggestions);
    });

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!id) return;

    let isMounted = true;

    getActionById(id)
      .then((action) => {
        if (!isMounted) return;

        // The author and managers still receive a removed action, but every
        // write on it answers 410: the detail explains why instead.
        if (action.moderation) {
          leaveRemovedAction();
          return;
        }

        setActionAuthorId(action.authorId);
        setSavedAction({
          title: action.title,
          description: action.details?.description ?? "",
          url: action.details?.url ?? "",
          format: action.details?.format,
        });

        reset({
          title: action.title,
          description: action.details?.description ?? "",
          startDate: toInputDate(action.startDate),
          endDate: toInputDate(action.endDate),
          startTime: toInputTime(action.startDate),
          endTime: toInputTime(action.endDate),
          type: action.type,
          slots: action.slots,
          format: action.details?.format,
          workloadHours: action.details?.workloadHours,
          area: action.details?.area ?? "",
          url: action.details?.url ?? "",
          campus: action.campus,
          address: action.details?.address
            ? {
                addressLine: action.details.address.addressLine ?? "",
                district: action.details.address.district ?? "",
                city: action.details.address.city ?? "",
                // The state picker only holds uppercase codes, and an action
                // saved before it existed may hold a lowercase one.
                state: (action.details.address.state ?? "")
                  .trim()
                  .toUpperCase(),
                zipCode: action.details.address.zipCode
                  ? action.details.address.zipCode.replace(
                      /^(\d{5})(\d)/,
                      "$1-$2",
                    )
                  : "",
              }
            : EMPTY_ADDRESS,
        } as ActionEditSchemaType);
      })
      .catch((error: unknown) => {
        if (!isMounted) return;
        if (error instanceof ApiError && error.status === 401) return;
        if (isActivityRemoved(error)) {
          leaveRemovedAction();
          return;
        }
        setLoadError(
          error instanceof ApiError && error.status === 404
            ? "notFound"
            : "connection",
        );
      })
      .finally(() => {
        if (isMounted) setIsLoadingAction(false);
      });

    return () => {
      isMounted = false;
    };
  }, [id, reset, loadAttempt, leaveRemovedAction]);

  const retryLoad = () => {
    setLoadError(null);
    setIsLoadingAction(true);
    setLoadAttempt((attempt) => attempt + 1);
  };

  const canDelete = Boolean(
    user && (user.id === actionAuthorId || user.isManager),
  );

  const handleRemovedByModeration = () => {
    setShowDeleteModal(false);
    leaveRemovedAction();
  };

  const handleDeleteConfirm = async () => {
    if (!id || isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);

    try {
      await deleteActivity(id);
      toast.success("Ação excluída.");
      if (!isScreenMounted()) return;
      setShowDeleteModal(false);
      navigate("/dashboard", { replace: true });
    } catch (error: unknown) {
      const status = error instanceof ApiError ? error.status : undefined;

      if (status === 401) return;

      if (isActivityRemoved(error)) {
        handleRemovedByModeration();
        return;
      }

      // Already deleted elsewhere: the outcome the user wanted, so a user who
      // left gets nothing, and one who stayed goes where a deletion leads.
      if (status === 404) {
        if (!isScreenMounted()) return;
        setShowDeleteModal(false);
        navigate("/dashboard", { replace: true });
        return;
      }

      const message =
        status === 403
          ? "Você não tem permissão para excluir esta ação."
          : "Não foi possível excluir a ação. Verifique sua conexão e tente novamente.";

      if (isScreenMounted()) {
        setDeleteError(message);
      } else {
        toast.error(message);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const buildPayload = (data: ActionEditSchemaType): UpdateActionPayload => {
    const payload: UpdateActionPayload = {};

    if (dirtyFields.title) payload.title = data.title;
    if (dirtyFields.description) payload.description = data.description;
    if (
      dirtyFields.startDate ||
      dirtyFields.startTime ||
      dirtyFields.endDate ||
      dirtyFields.endTime
    ) {
      payload.startDate = new Date(
        `${data.startDate}T${data.startTime}:00`,
      ).toISOString();
      payload.endDate = new Date(
        `${data.endDate}T${data.endTime}:00`,
      ).toISOString();
    }
    if (dirtyFields.type) payload.type = data.type;
    if (dirtyFields.slots) payload.slots = data.slots;
    if (dirtyFields.workloadHours) payload.workloadHours = data.workloadHours;
    if (dirtyFields.area) payload.area = data.area.trim();
    if (dirtyFields.campus) payload.campus = data.campus;
    if (dirtyFields.format) payload.format = data.format;

    // Online and hybrid actions require a link, so switching to one of them
    // sends the current link along with the new format, even if it was not
    // edited. In person the field is hidden, so a link typed before the
    // switch is dropped, as the create form does. The check has to match the
    // schema's: a link it did not validate must not be sent.
    if (
      data.format !== "IN_PERSON" &&
      (data.url !== savedAction.url || dirtyFields.format)
    ) {
      payload.url = data.url;
    }

    // `AddressSchema` is not partial on the API: every address object has to
    // carry the five fields, so one changed subfield sends the whole block.
    const addressChanged = Object.values(dirtyFields.address ?? {}).some(
      Boolean,
    );

    if (data.format !== "ONLINE" && (addressChanged || dirtyFields.format)) {
      payload.address = toAddressPayload(data.address);
    }

    return payload;
  };

  const executeSubmit = async (data: ActionEditSchemaType) => {
    if (!id) return;
    setGeneralError(null);

    const payload = buildPayload(data);

    // Nothing changed: no request, and the screen stays where it is.
    if (Object.keys(payload).length === 0) return;

    try {
      await updateAction(id, payload);
      if (isScreenMounted()) navigate(`/activity/${id}`, { replace: true });
    } catch (error) {
      if (isActivityRemoved(error)) {
        handleRemovedByModeration();
      } else if (isScreenMounted()) {
        handleActionApiErrors(error, setError, setGeneralError);
      } else {
        toastLateSaveError(error);
      }
    }
  };

  const onSubmit = async (formData: ActionEditSchemaType) => {
    let data = formData;
    if (data.format !== "ONLINE") {
      const resolved = resolveCity(data.address?.city ?? "", municipalities);
      if ("error" in resolved) {
        setError(
          "address.city",
          { message: resolved.error },
          { shouldFocus: true },
        );
        return;
      }
      if (data.address) {
        data = { ...data, address: { ...data.address, city: resolved.city } };
      }
    }

    if (dirtyFields.format && data.format === "ONLINE") {
      setPendingData(data);
      setIsConfirmModalOpen(true);
      return;
    }

    await executeSubmit(data);
  };

  const handleConfirmModal = async () => {
    if (!pendingData) return;
    try {
      setIsConfirming(true);
      await executeSubmit(pendingData);
    } finally {
      setIsConfirming(false);
      setIsConfirmModalOpen(false);
      setPendingData(null);
    }
  };

  // Every branch shares this first child, so React keeps the live region
  // mounted from loading to loaded (or to a retry): one inserted together with
  // its text is often not announced.
  const withLoadingStatus = (content: ReactNode) => (
    <>
      <LoadingStatus isLoading={isLoadingAction} message="Carregando..." />
      {content}
    </>
  );

  if (isLoadingAction) {
    return withLoadingStatus(<EditActionSkeleton />);
  }

  if (loadError === "connection") {
    return withLoadingStatus(
      <div className="flex-1 flex flex-col items-center justify-center gap-4 py-20 px-4">
        <p role="alert" className="text-gray-500">
          Não foi possível carregar a ação. Verifique sua conexão e tente
          novamente.
        </p>
        <Button onClick={retryLoad}>Tentar novamente</Button>
      </div>,
    );
  }

  if (notFound) {
    return withLoadingStatus(
      <div className="flex-1 flex items-center justify-center py-20">
        <p className="text-gray-500">Ação não encontrada.</p>
      </div>,
    );
  }

  return withLoadingStatus(
    <>
      <PageBackground className="w-full flex-1">
        <div className="page-container py-10">
          {generalError && (
            <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-2xl text-sm font-medium flex items-center justify-between shadow-sm">
              <span>{generalError}</span>
              <button
                type="button"
                onClick={() => setGeneralError(null)}
                className="text-red-500 hover:text-red-700 font-bold ml-4"
              >
                ✕
              </button>
            </div>
          )}

          <form
            onSubmit={handleSubmit(onSubmit)}
            className="bg-white rounded-2xl shadow-sm px-6 pt-6 pb-6 md:px-10 md:pt-10 md:pb-6 space-y-6"
          >
            {/* The prototype draws the title with no visible label. */}
            <Input
              aria-label="Título"
              placeholder="Título"
              error={errors.title?.message}
              {...register("title")}
            />

            <Textarea
              label="Descrição"
              placeholder="Descreva os detalhes da ação..."
              className="min-h-[150px]"
              error={errors.description?.message}
              {...register("description")}
            />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <fieldset>
                    <legend className="block text-sm font-medium text-gray-700 mb-1">
                      Horário
                    </legend>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label
                          htmlFor="edit-start-time"
                          className="block text-xs text-gray-500 mb-1"
                        >
                          Início
                        </label>
                        <Controller
                          name="startTime"
                          control={control}
                          render={({ field }) => (
                            <TimeInput
                              id="edit-start-time"
                              aria-label="Horário de início"
                              error={errors.startTime?.message}
                              value={field.value ?? ""}
                              onChange={field.onChange}
                              ref={field.ref}
                            />
                          )}
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="edit-end-time"
                          className="block text-xs text-gray-500 mb-1"
                        >
                          Fim
                        </label>
                        <Controller
                          name="endTime"
                          control={control}
                          render={({ field }) => (
                            <TimeInput
                              id="edit-end-time"
                              aria-label="Horário de encerramento"
                              error={errors.endTime?.message}
                              value={field.value ?? ""}
                              onChange={field.onChange}
                              ref={field.ref}
                            />
                          )}
                        />
                      </div>
                    </div>
                  </fieldset>
                  <fieldset>
                    <legend className="block text-sm font-medium text-gray-700 mb-1">
                      Data
                    </legend>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label
                          htmlFor="edit-start-date"
                          className="block text-xs text-gray-500 mb-1"
                        >
                          Início
                        </label>
                        <Controller
                          name="startDate"
                          control={control}
                          render={({ field }) => (
                            <DatePicker
                              id="edit-start-date"
                              aria-label="Data de início"
                              error={errors.startDate?.message}
                              value={field.value ?? ""}
                              onChange={field.onChange}
                              ref={field.ref}
                            />
                          )}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="edit-end-date"
                          className="block text-xs text-gray-500 mb-1"
                        >
                          Fim
                        </label>
                        <Controller
                          name="endDate"
                          control={control}
                          render={({ field }) => (
                            <DatePicker
                              id="edit-end-date"
                              aria-label="Data de encerramento"
                              error={errors.endDate?.message}
                              value={field.value ?? ""}
                              onChange={field.onChange}
                              ref={field.ref}
                            />
                          )}
                        />
                      </div>
                    </div>
                  </fieldset>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Select
                    size="sm"
                    label="Tipo da ação"
                    options={ACTION_TYPE_OPTIONS}
                    error={errors.type?.message}
                    {...register("type")}
                  />
                  <Input
                    size="sm"
                    type="number"
                    min={1}
                    placeholder="0"
                    label="Número de vagas"
                    error={errors.slots?.message}
                    {...register("slots")}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Select
                    size="sm"
                    label="Formato da ação"
                    options={ACTION_FORMAT_OPTIONS}
                    error={errors.format?.message}
                    {...register("format")}
                  />
                  <Input
                    size="sm"
                    type="number"
                    min={1}
                    placeholder="0"
                    label="Carga horária"
                    error={errors.workloadHours?.message}
                    {...register("workloadHours")}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Input
                      size="sm"
                      label="Área de atuação"
                      list="edit-area-suggestions"
                      placeholder="Digite ou selecione"
                      error={errors.area?.message}
                      {...register("area")}
                    />
                    <datalist id="edit-area-suggestions">
                      {areaSuggestions.map((suggestion) => (
                        <option key={suggestion} value={suggestion} />
                      ))}
                    </datalist>
                  </div>
                  {currentFormat !== "IN_PERSON" && (
                    <Input
                      size="sm"
                      label="Link para o evento"
                      placeholder="Ex: https://meet.google.com/abc-defg-hij"
                      error={errors.url?.message}
                      {...register("url", {
                        onBlur: (e) => {
                          // Focusing the field must not rewrite an old link.
                          if (e.target.value === savedAction.url) return;
                          setValue("url", normalizeActionUrl(e.target.value));
                        },
                      })}
                    />
                  )}
                </div>
              </div>

              <div className="space-y-4">
                <div
                  className={`transition-opacity duration-200 ${
                    currentFormat === "ONLINE"
                      ? "opacity-40 pointer-events-none select-none"
                      : "opacity-100"
                  }`}
                >
                  <AddressBlock
                    addressLineRegistration={register("address.addressLine")}
                    districtRegistration={register("address.district")}
                    zipCodeRegistration={register("address.zipCode")}
                    cityRegistration={register("address.city")}
                    stateRegistration={register("address.state")}
                    municipalities={municipalities}
                    city={addressCity}
                    onCityChange={(city) => {
                      setValue("address.city", city, { shouldDirty: true });
                      clearErrors("address.city");
                    }}
                    disabled={currentFormat === "ONLINE"}
                    errors={{
                      addressLine: errors.address?.addressLine?.message,
                      district: errors.address?.district?.message,
                      zipCode: errors.address?.zipCode?.message,
                      city: errors.address?.city?.message,
                      state: errors.address?.state?.message,
                    }}
                  />
                </div>

                <Select
                  size="sm"
                  label="Campus"
                  options={ACTION_CAMPUS_OPTIONS}
                  error={errors.campus?.message}
                  {...register("campus")}
                />
              </div>
            </div>

            <div className="flex justify-between gap-3 pt-4">
              {canDelete ? (
                <Button
                  type="button"
                  size="sm"
                  rounded
                  className="rounded-full px-6 py-2.5 font-medium text-white !bg-[#C81A17] hover:!bg-red-700 transition-colors border-none cursor-pointer"
                  onClick={() => setShowDeleteModal(true)}
                >
                  Excluir ação
                </Button>
              ) : (
                <div />
              )}
              <div className="flex gap-3">
                <Button
                  type="button"
                  size="sm"
                  rounded
                  variant="secondary"
                  className="rounded-full px-8 py-2.5 font-medium"
                  onClick={() => navigate(-1)}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  rounded
                  variant="primary"
                  className="rounded-full px-8 py-2.5 font-medium"
                  isLoading={isSubmitting || isConfirming}
                  disabled={isSubmitting || isConfirming}
                >
                  Salvar
                </Button>
              </div>
            </div>
          </form>
        </div>
      </PageBackground>
      <ConfirmFormatModal
        isOpen={isConfirmModalOpen}
        isLoading={isConfirming}
        onConfirm={handleConfirmModal}
        onClose={() => {
          setIsConfirmModalOpen(false);
          setPendingData(null);
        }}
      />
      {showDeleteModal && (
        <DeleteActionModal
          isLoading={isDeleting}
          errorMessage={deleteError}
          onConfirmDelete={handleDeleteConfirm}
          onClose={() => {
            setShowDeleteModal(false);
            setDeleteError(null);
          }}
        />
      )}
    </>,
  );
}

/** The edit form's card: title, cover, the two-column fields and the buttons. */
function EditActionSkeleton() {
  return (
    <PageBackground className="w-full flex-1">
      <div aria-busy="true" className="page-container py-10">
        <div
          aria-hidden="true"
          className="bg-white rounded-2xl shadow-sm px-6 pt-6 pb-6 md:px-10 md:pt-10 md:pb-6 space-y-6"
        >
          <Skeleton radius="lg" className="h-12 w-full" />
          <Skeleton radius="xl" className="h-48 w-full" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="flex flex-col gap-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton radius="lg" className="h-11 w-full" />
              </div>
            ))}
          </div>
          <Skeleton radius="lg" className="h-32 w-full" />
          <div className="flex justify-end gap-3">
            <Skeleton radius="lg" className="h-11 w-28" />
            <Skeleton radius="lg" className="h-11 w-28" />
          </div>
        </div>
      </div>
    </PageBackground>
  );
}
