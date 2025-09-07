import { SetStateAction, useEffect, useState, useCallback, useRef } from "react";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "../ui/table";
import Badge from "../ui/badge/Badge";
import { editMapping, getMappingById, getTable, createMapping, softDeleteMapping, restoreMapping } from "../../service/mappingsService";
import { useModal } from "../../hooks/useModal";
import { Modal } from "../ui/modal";
import Button from "../../components/common/Button";
import Label from "../form/Label";
// import Input from "../form/input/InputField";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import ComponentCard from "../../components/common/ComponentCard";
import PageMeta from "../../components/common/PageMeta";
import { MappingTable } from "../../model/MappingTable";
import { Mapping, RestConfig } from "../../model/Mapping";
import Alert from "../ui/alert/Alert";
import { useNotifications } from "../../context/NotificationContext";

export default function MappingsTable() {
  const [mappings, setMappings] = useState<MappingTable[]>([]);
  const { isOpen: isCreateOpen, openModal: openCreateModal, closeModal: closeCreateModal } = useModal();
  const { isOpen: isEditOpen, openModal: openEditModal, closeModal: closeEditModal } = useModal();
  const { isOpen: isSoftDeleteOpen, openModal: openSoftDeleteModal, closeModal: closeSoftDeleteModal } = useModal();
  const { isOpen: isPreviewOpen, openModal: openPreviewModal, closeModal: closePreviewModal } = useModal();
  const [selectedMapping, setSelectedMapping] = useState<MappingTable | null>(null);
  const [editForm, setEditForm] = useState<Mapping | null>(null);
  const [activeTab, setActiveTab] = useState<"tab1" | "tab2" | "tab3">("tab1");
  const { addNotification } = useNotifications();
  const [createForm, setCreateForm] = useState<Mapping>({
    id: "", // will be auto-generated
    operation: "",
    version: 1,
    status: "Enabled",
    lastModified: new Date(),
    soap: {
      endpoint: "",
      headers: "",
      requestPayload: "",
      responsePayload: ""},
    rest : {
      endpoint: "",
      headers: "",
      requestPayload: "",
      responsePayload: ""},
    restSource : {
      endpoint: "",
      headers: "",
      requestPayload: "",
      responsePayload: ""},
    restDestination : {
      endpoint: "",
      headers: "",
      requestPayload: "",
      responsePayload: ""},
  });

  // State for managing REST endpoint modals
  const [restEndpoints, setRestEndpoints] = useState<RestConfig[]>([]);
  const [isRestModalOpen, setIsRestModalOpen] = useState(false);
  const [editingRestIndex, setEditingRestIndex] = useState<number | null>(null);
  const [currentRestConfig, setCurrentRestConfig] = useState<RestConfig>({
    endpoint: "",
    headers: "",
    requestPayload: "",
    responsePayload: ""
  });

  // State for edit modal REST endpoints
  const [editRestEndpoints, setEditRestEndpoints] = useState<RestConfig[]>([]);
  const [isEditRestModalOpen, setIsEditRestModalOpen] = useState(false);
  const [editingEditRestIndex, setEditingEditRestIndex] = useState<number | null>(null);
  const [currentEditRestConfig, setCurrentEditRestConfig] = useState<RestConfig>({
    endpoint: "",
    headers: "",
    requestPayload: "",
    responsePayload: ""
  });
  const [isEditMultipleRestMode, setIsEditMultipleRestMode] = useState(false);

  // Ref to prevent multiple API calls
  const hasLoadedRef = useRef(false);

  // Validation state
  const [createFormErrors, setCreateFormErrors] = useState<Record<string, string>>({});
  const [editFormErrors, setEditFormErrors] = useState<Record<string, string>>({});
  const [restModalErrors, setRestModalErrors] = useState<Record<string, string>>({});
  const [editRestModalErrors, setEditRestModalErrors] = useState<Record<string, string>>({});

  // Alert state
  const [alert, setAlert] = useState<
    | { variant: "success" | "error" | "warning" | "info"; title: string; message: string }
    | null
  >(null);

  const showSuccess = useCallback((title: string, message: string) => {
    setAlert({ variant: "success", title, message });
    // Add to notification system
    addNotification({ variant: "success", title, message });
    // Auto-dismiss after 5 seconds
    setTimeout(() => {
      setAlert(null);
    }, 5000);
  }, [addNotification]);
  
  const showError = useCallback((title: string, message: string) => {
    setAlert({ variant: "error", title, message });
    // Add to notification system
    addNotification({ variant: "error", title, message });
    // Auto-dismiss after 5 seconds
    setTimeout(() => {
      setAlert(null);
    }, 5000);
  }, [addNotification]);
  
  const clearAlert = () => setAlert(null);

  // Validation functions
  const validateCreateForm = (): boolean => {
    const errors: Record<string, string> = {};

    // Validate operation (required)
    if (!createForm.operation || createForm.operation.trim() === "") {
      errors.operation = "Operation is required";
    }

    // Validate version (required, positive number)
    if (!createForm.version || createForm.version < 1) {
      errors.version = "Version must be a positive number";
    }

    // Validate status (required)
    if (!createForm.status || createForm.status.trim() === "") {
      errors.status = "Status is required";
    }

    // Validate based on active tab
    if (activeTab === "tab1") {
      // SOAP ↔ REST validation
      if (!createForm.soap?.endpoint || createForm.soap.endpoint.trim() === "") {
        errors.soapEndpoint = "SOAP endpoint is required";
      }
      if (!createForm.rest?.endpoint || createForm.rest.endpoint.trim() === "") {
        errors.restEndpoint = "REST endpoint is required";
      }
    } else if (activeTab === "tab2") {
      // REST Source ↔ REST Destination validation
      if (!createForm.restSource?.endpoint || createForm.restSource.endpoint.trim() === "") {
        errors.restSourceEndpoint = "REST source endpoint is required";
      }
      if (!createForm.restDestination?.endpoint || createForm.restDestination.endpoint.trim() === "") {
        errors.restDestinationEndpoint = "REST destination endpoint is required";
      }
    } else if (activeTab === "tab3") {
      // MultiMapping validation
      if (!createForm.soap?.endpoint || createForm.soap.endpoint.trim() === "") {
        errors.soapEndpoint = "SOAP endpoint is required";
      }
      if (restEndpoints.length === 0) {
        errors.restEndpoints = "At least one REST endpoint is required";
      }
    }

    setCreateFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const validateEditForm = (): boolean => {
    const errors: Record<string, string> = {};

    // Validate operation (required)
    if (!editForm?.operation || editForm.operation.trim() === "") {
      errors.operation = "Operation is required";
    }

    // Validate version (required, positive number)
    if (!editForm?.version || editForm.version < 1) {
      errors.version = "Version must be a positive number";
    }

    // Validate status (required)
    if (!editForm?.status || editForm.status.trim() === "") {
      errors.status = "Status is required";
    }

    // Validate based on existing data structure
    if (editForm?.soap?.endpoint || editForm?.rest?.endpoint) {
      // SOAP ↔ REST validation
      if (!editForm.soap?.endpoint || editForm.soap.endpoint.trim() === "") {
        errors.soapEndpoint = "SOAP endpoint is required";
      }
      if (!editForm.rest?.endpoint || editForm.rest.endpoint.trim() === "") {
        errors.restEndpoint = "REST endpoint is required";
      }
    } else if (editForm?.restSource?.endpoint || editForm?.restDestination?.endpoint) {
      // REST Source ↔ REST Destination validation
      if (!editForm.restSource?.endpoint || editForm.restSource.endpoint.trim() === "") {
        errors.restSourceEndpoint = "REST source endpoint is required";
      }
      if (!editForm.restDestination?.endpoint || editForm.restDestination.endpoint.trim() === "") {
        errors.restDestinationEndpoint = "REST destination endpoint is required";
      }
    }

    setEditFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const validateRestModal = (): boolean => {
    const errors: Record<string, string> = {};

    if (!currentRestConfig.endpoint || currentRestConfig.endpoint.trim() === "") {
      errors.endpoint = "REST endpoint is required";
    }

    setRestModalErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const validateEditRestModal = (): boolean => {
    const errors: Record<string, string> = {};

    if (!currentEditRestConfig.endpoint || currentEditRestConfig.endpoint.trim() === "") {
      errors.endpoint = "REST endpoint is required";
    }

    setEditRestModalErrors(errors);
    return Object.keys(errors).length === 0;
  };

  function handleAI(): void {
    console.log("Handle AI api calling here");
  }

    const handleSoftDeleteConfirm = async () => {
    if (selectedMapping) {
      try {
        await softDeleteMapping(selectedMapping.id);
        // Update the mapping status in the local state
        setMappings((prev) =>
          prev.map((m) =>
            m.id === selectedMapping.id 
              ? { ...m, status: "Disabled", isDeleted: true, deletedAt: new Date() }
              : m
          )
        );
        showSuccess("Mapping disabled", `Mapping ${selectedMapping.operation} is disabled.`);
      } catch (error) {
        console.error("Failed to soft delete Mapping:", error);
        showError("Failed to disable mapping", String(error));
      }
      setSelectedMapping(null);
      closeSoftDeleteModal();
    }
  };

  const handleRestore = async (id: string) => {
    try {
      await restoreMapping(id);
      // Update the mapping status in the local state
      setMappings((prev) =>
        prev.map((m) =>
          m.id === id 
            ? { ...m, status: "Enabled", isDeleted: false, deletedAt: undefined }
            : m
        )
      );
      showSuccess("Mapping restored", "The mapping is active again.");
    } catch (error) {
      console.error("Failed to restore Mapping:", error);
      showError("Failed to restore mapping", String(error));
    }
  };

const handleEditConfirm = async () => {
  if (selectedMapping) {
    // Validate form before proceeding
    if (!validateEditForm()) {
      showError("Validation Error", "Please fix the validation errors before saving.");
      return;
    }

    try {
      // Prepare the edit form data with proper REST endpoint serialization
      const updatedEditForm = { ...editForm! };
      
      // If we're in multiple REST mode, serialize the endpoints
      if (isEditMultipleRestMode && editRestEndpoints.length > 0) {
        if (editRestEndpoints.length === 1) {
          // Single REST endpoint - store normally
          updatedEditForm.rest = editRestEndpoints[0];
        } else {
          // Multiple REST endpoints - serialize as JSON and store in headers field
          const multipleRestData = {
            isMultiple: true,
            endpoints: editRestEndpoints
          };
          updatedEditForm.rest = {
            endpoint: editRestEndpoints[0].endpoint, // Store first endpoint as primary
            headers: JSON.stringify(multipleRestData), // Store all endpoints as JSON in headers
            requestPayload: editRestEndpoints[0].requestPayload,
            responsePayload: editRestEndpoints[0].responsePayload
          };
        }
      }
      
      await editMapping(selectedMapping.id, updatedEditForm);
      setMappings((prev) =>
        prev.map((m) =>
          m.id === selectedMapping.id
            ? {
                ...m,
                operation: updatedEditForm?.operation ?? m.operation,
                version: updatedEditForm?.version ?? m.version,
                status: updatedEditForm?.status ?? m.status,
                lastModified: new Date(),
              }
            : m
        )
      );
      showSuccess("Mapping updated", "Changes saved successfully.");
    } catch (error) {
      console.error("Failed to edit Mapping:", error);
      showError("Failed to update mapping", String(error));
    }
    setSelectedMapping(null);
    closeEditModal();
  }
};

  const handleCreateConfirm = async () => {
    // Validate form before proceeding
    if (!validateCreateForm()) {
      showError("Validation Error", "Please fix the validation errors before saving.");
      return;
    }

    try {
      // find max id from current mappings
      const lastId = mappings.length > 0 ? Math.max(...mappings.map(m => parseInt(m.id))) : 0;

      // If we have multiple REST endpoints, serialize them as JSON in the headers field
      let restConfig: RestConfig | null = null;
      
      if (restEndpoints.length > 0) {
        if (restEndpoints.length === 1) {
          // Single REST endpoint - store normally
          restConfig = restEndpoints[0];
        } else {
          // Multiple REST endpoints - serialize as JSON and store in headers field
          const multipleRestData = {
            isMultiple: true,
            endpoints: restEndpoints
          };
          restConfig = {
            endpoint: restEndpoints[0].endpoint, // Store first endpoint as primary
            headers: JSON.stringify(multipleRestData), // Store all endpoints as JSON in headers
            requestPayload: restEndpoints[0].requestPayload,
            responsePayload: restEndpoints[0].responsePayload
          };
        }
      }

      // Prepare the mapping data for the backend
      const newMapping: Mapping = {
        ...createForm,
        id: (lastId + 1).toString(),
        lastModified: new Date(),
        rest: restConfig,
      };

      await createMapping(newMapping);

    setMappings(prev => [...prev, {
      id: newMapping.id,
      operation: newMapping.operation,
      version: newMapping.version,
      status: newMapping.status,
      lastModified: newMapping.lastModified,
    }]);

    setCreateForm({
      id: "",
      operation: "",
      version: 1,
      status: "Enabled",
      lastModified: new Date(),
      soap: {
        endpoint: "",
        headers: "",
        requestPayload: "",
        responsePayload: ""},
      rest : {
        endpoint: "",
        headers: "",
        requestPayload: "",
        responsePayload: ""},
      restSource : {
        endpoint: "",
        headers: "",
        requestPayload: "",
        responsePayload: ""},
      restDestination : {
        endpoint: "",
        headers: "",
        requestPayload: "",
        responsePayload: ""},
    });

    setRestEndpoints([]);
    setCreateFormErrors({});
    closeCreateModal();
    showSuccess("Mapping created", `Created ${newMapping.operation}.`);
  } catch (error) {
    console.error("Failed to create Mapping:", error);
    showError("Failed to create mapping", String(error));
  }
};

  const updateNested = (key: string, subKey: string, value: string) => {
    setEditForm(prev => {
      if (!prev) return null;
      const currentSection = prev[key as keyof Mapping] as RestConfig | null;
      if (!currentSection) return prev;
      return {
        ...prev,
        [key]: {
          ...currentSection,
          [subKey]: value
        }
      };
    });
  };

  const updateCreateNested = (key: string, subKey: string, value: string) => {
    setCreateForm(prev => {
      const currentSection = prev[key as keyof Mapping] as RestConfig;
      return {
        ...prev,
        [key]: {
          ...currentSection,
          [subKey]: value
        }
      };
    });
  };

  // REST endpoint management functions
  const openRestModal = (index?: number) => {
    if (index !== undefined) {
      setEditingRestIndex(index);
      setCurrentRestConfig(restEndpoints[index]);
    } else {
      setEditingRestIndex(null);
      setCurrentRestConfig({
        endpoint: "",
        headers: "",
        requestPayload: "",
        responsePayload: ""
      });
    }
    setIsRestModalOpen(true);
  };

  const closeRestModal = () => {
    setIsRestModalOpen(false);
    setEditingRestIndex(null);
    setCurrentRestConfig({
      endpoint: "",
      headers: "",
      requestPayload: "",
      responsePayload: ""
    });
    setRestModalErrors({});
  };

  const saveRestConfig = () => {
    // Validate form before proceeding
    if (!validateRestModal()) {
      return;
    }

    if (editingRestIndex !== null) {
      // Update existing REST endpoint
      const updatedEndpoints = [...restEndpoints];
      updatedEndpoints[editingRestIndex] = currentRestConfig;
      setRestEndpoints(updatedEndpoints);
    } else {
      // Add new REST endpoint
      setRestEndpoints([...restEndpoints, currentRestConfig]);
    }
    closeRestModal();
  };

  const deleteRestConfig = (index: number) => {
    const updatedEndpoints = restEndpoints.filter((_, i) => i !== index);
    setRestEndpoints(updatedEndpoints);
  };

  // Edit modal REST endpoint management functions
  const openEditRestModal = (index?: number) => {
    if (index !== undefined) {
      setEditingEditRestIndex(index);
      setCurrentEditRestConfig(editRestEndpoints[index]);
    } else {
      setEditingEditRestIndex(null);
      setCurrentEditRestConfig({
        endpoint: "",
        headers: "",
        requestPayload: "",
        responsePayload: ""
      });
    }
    setIsEditRestModalOpen(true);
  };

  const closeEditRestModal = () => {
    setIsEditRestModalOpen(false);
    setEditingEditRestIndex(null);
    setCurrentEditRestConfig({
      endpoint: "",
      headers: "",
      requestPayload: "",
      responsePayload: ""
    });
    setEditRestModalErrors({});
  };

  const saveEditRestConfig = () => {
    // Validate form before proceeding
    if (!validateEditRestModal()) {
      return;
    }

    if (editingEditRestIndex !== null) {
      // Update existing REST endpoint
      const updatedEndpoints = [...editRestEndpoints];
      updatedEndpoints[editingEditRestIndex] = currentEditRestConfig;
      setEditRestEndpoints(updatedEndpoints);
    } else {
      // Add new REST endpoint
      setEditRestEndpoints([...editRestEndpoints, currentEditRestConfig]);
    }
    closeEditRestModal();
  };

  const deleteEditRestConfig = (index: number) => {
    const updatedEndpoints = editRestEndpoints.filter((_, i) => i !== index);
    setEditRestEndpoints(updatedEndpoints);
  };


  useEffect(() => {
    // Prevent multiple API calls using ref
    if (hasLoadedRef.current) {
      console.log("Skipping API call - already loaded");
      return;
    }

    console.log("Starting to load mappings...");
    hasLoadedRef.current = true;
    
    getTable()
      .then((data: SetStateAction<MappingTable[]>) => {
        console.log("API getMappings response:", data);
        setMappings(data);
        // Show success notification only once
        setAlert({ variant: "success", title: "Loaded", message: "Mappings loaded successfully." });
        addNotification({ variant: "success", title: "Loaded", message: "Mappings loaded successfully." });
        setTimeout(() => setAlert(null), 5000);
      })
      .catch((error) => {
        console.error("Failed to fetch mappings:", error);
        // Reset the ref on error so we can retry
        hasLoadedRef.current = false;
        // Show error notification
        setAlert({ variant: "error", title: "Failed to load mappings", message: String(error) });
        addNotification({ variant: "error", title: "Failed to load mappings", message: String(error) });
        setTimeout(() => setAlert(null), 5000);
      });
  }, [addNotification]); // Only addNotification dependency


  const getStatusColor = (status: string): "success" | "warning" | "error" => {
  if (status.toLowerCase() === "enabled") return "success";
  if (status.toLowerCase().includes("review")) return "warning";
  if (status.toLowerCase() === "disabled") return "error";
  return "error"; // default to error if unknown
};


  return (
    <>
      {alert && (
        <div 
          className="fixed top-20 right-4 z-50 max-w-sm animate-in slide-in-from-right-2 duration-300"
        >
          <div className="relative">
            <button
              onClick={clearAlert}
              className="absolute -top-2 -right-2 w-6 h-6 bg-gray-200 hover:bg-gray-300 rounded-full flex items-center justify-center text-gray-600 hover:text-gray-800 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            <Alert variant={alert.variant} title={alert.title} message={alert.message} />
          </div>
        </div>
      )}
      <PageMeta
        title="React.js Basic Tables Dashboard | TailAdmin - Next.js Admin Dashboard Template"
        description="This is React.js Basic Tables Dashboard page for TailAdmin - React.js Tailwind CSS Admin Dashboard Template"
      />
      <PageBreadcrumb pageTitle="Mappings" />
      <div className="space-y-6">
        <ComponentCard
          title={
            <div className="flex items-center justify-between w-full">
              <span>Mapping Table</span>
              <Button type="button" onClick={openCreateModal}>
                + Create New
              </Button>
            </div>
          }
        >
          <div className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-white/[0.05] dark:bg-white/[0.03]">
            <div className="max-w-full overflow-x-auto">
              <Table>
                <TableHeader className="border-b border-gray-100 dark:border-white/[0.05]">
                  <TableRow>
                    <TableCell isHeader className="px-5 py-3 text-start">Operation</TableCell>
                    <TableCell isHeader className="px-5 py-3 text-center">Version</TableCell>
                    <TableCell isHeader className="px-5 py-3 text-center">Status</TableCell>
                    <TableCell isHeader className="px-5 py-3 text-start">Last Modified</TableCell>
                    <TableCell isHeader className="px-5 py-3 text-center">Actions</TableCell>
                  </TableRow>
                </TableHeader>

                <TableBody className="divide-y divide-gray-100 dark:divide-white/[0.05]">
                  {mappings.map((MappingTable, index) => (
                    <TableRow key={index}>
                      <TableCell className="px-5 py-4">{MappingTable.operation}</TableCell>
                      <TableCell className="px-5 py-4 text-center">{MappingTable.version}</TableCell>
                      <TableCell className="px-5 py-4 text-center">
                        <div className="flex flex-col gap-1">
                          <Badge size="sm" color={getStatusColor(MappingTable.status)}>
                            {MappingTable.status}
                          </Badge>
                          {MappingTable.isDeleted && MappingTable.deletedAt && (
                            <div className="text-xs text-gray-500">
                              Disabled: {new Date(MappingTable.deletedAt).toLocaleDateString()}
                            </div>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="px-5 py-4">
                        {new Date(MappingTable.lastModified).toLocaleString()}
                      </TableCell>
                      <TableCell className="px-5 py-4 text-center">
                        <div className="flex gap-2 justify-center">
                        {MappingTable.isDeleted ? (
                          // Show preview button for deleted mappings
                          <button
                            onClick={async () => {
                              const fullMapping = await getMappingById(MappingTable.id);
                              setEditForm(fullMapping);
                              setSelectedMapping(MappingTable);
                              openPreviewModal();
                            }}
                            className="flex w-full items-center justify-center gap-2 rounded-full border border-blue-300 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-700 shadow-theme-xs hover:bg-blue-100 hover:text-blue-800 dark:border-blue-700 dark:bg-blue-800/20 dark:text-blue-400 dark:hover:bg-blue-800/30 lg:inline-flex lg:w-auto"
                            title="Preview Mapping"
                          >
                            <svg
                              className="fill-current"
                              width="18"
                              height="18"
                              viewBox="0 0 18 18"
                              fill="none"
                              xmlns="http://www.w3.org/2000/svg"
                            >
                              <path
                                d="M9 3C4.5 3 0.75 6.75 0.75 12C0.75 17.25 4.5 21 9 21C13.5 21 17.25 17.25 17.25 12C17.25 6.75 13.5 3 9 3ZM9 19.5C5.4 19.5 2.25 16.35 2.25 12C2.25 7.65 5.4 4.5 9 4.5C12.6 4.5 15.75 7.65 15.75 12C15.75 16.35 12.6 19.5 9 19.5ZM9 6C6.75 6 4.5 8.25 4.5 12C4.5 15.75 6.75 18 9 18C11.25 18 13.5 15.75 13.5 12C13.5 8.25 11.25 6 9 6ZM9 16.5C7.35 16.5 6 15.15 6 13.5C6 11.85 7.35 10.5 9 10.5C10.65 10.5 12 11.85 12 13.5C12 15.15 10.65 16.5 9 16.5Z"
                                fill=""
                              />
                            </svg>
                          </button>
                        ) : (
                          // Show edit button for active mappings
                          <button
                            onClick={async () => {
                              const fullMapping = await getMappingById(MappingTable.id);
                              setEditForm(fullMapping);
                              setSelectedMapping(MappingTable);
                              
                              // Initialize edit REST endpoints
                              if (fullMapping.rest) {
                                // Check if this is a multiple REST endpoints mapping (stored as JSON in headers)
                                try {
                                  const headersData = fullMapping.rest.headers;
                                  if (headersData) {
                                    const parsedData = JSON.parse(headersData);
                                    if (parsedData.isMultiple && parsedData.endpoints) {
                                      // This is a multiple REST endpoints mapping
                                      setEditRestEndpoints(parsedData.endpoints);
                                      setIsEditMultipleRestMode(true);
                                    } else {
                                      // This is a single REST endpoint mapping
                                      setEditRestEndpoints([fullMapping.rest]);
                                      setIsEditMultipleRestMode(false);
                                    }
                                  } else {
                                    // No headers data, treat as single REST endpoint
                                    setEditRestEndpoints([fullMapping.rest]);
                                    setIsEditMultipleRestMode(false);
                                  }
                                } catch {
                                  // If JSON parsing fails, treat as single REST endpoint
                                  setEditRestEndpoints([fullMapping.rest]);
                                  setIsEditMultipleRestMode(false);
                                }
                              } else {
                                setEditRestEndpoints([]);
                                setIsEditMultipleRestMode(false);
                              }
                              
                              openEditModal();
                            }}
                            className="flex w-full items-center justify-center gap-2 rounded-full border border-gray-300 bg-white px-4 py-3 text-sm font-medium text-gray-700 shadow-theme-xs hover:bg-gray-50 hover:text-gray-800 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-white/[0.03] dark:hover:text-gray-200 lg:inline-flex lg:w-auto"
                            title="Edit Mapping"
                          >
                            <svg
                              className="fill-current"
                              width="18"
                              height="18"
                              viewBox="0 0 18 18"
                              fill="none"
                              xmlns="http://www.w3.org/2000/svg"
                            >
                              <path
                                fillRule="evenodd"
                                clipRule="evenodd"
                                d="M15.0911 2.78206C14.2125 1.90338 12.7878 1.90338 11.9092 2.78206L4.57524 10.116C4.26682 10.4244 4.0547 10.8158 3.96468 11.2426L3.31231 14.3352C3.25997 14.5833 3.33653 14.841 3.51583 15.0203C3.69512 15.1996 3.95286 15.2761 4.20096 15.2238L7.29355 14.5714C7.72031 14.4814 8.11172 14.2693 8.42013 13.9609L15.7541 6.62695C16.6327 5.74827 16.6327 4.32365 15.7541 3.44497L15.0911 2.78206ZM12.9698 3.84272C13.2627 3.54982 13.7376 3.54982 14.0305 3.84272L14.6934 4.50563C14.9863 4.79852 14.9863 5.2734 14.6934 5.56629L14.044 6.21573L12.3204 4.49215L12.9698 3.84272ZM11.2597 5.55281L5.6359 11.1766C5.53309 11.2794 5.46238 11.4099 5.43238 11.5522L5.01758 13.5185L6.98394 13.1037C7.1262 13.0737 7.25666 13.003 7.35947 12.9002L12.9833 7.27639L11.2597 5.55281Z"
                                fill=""
                              />
                            </svg>
                          </button>
                        )}
                        {MappingTable.isDeleted ? (
                          // Show restore button for deleted mappings with new icon
                          <button
                            onClick={() => handleRestore(MappingTable.id)}
                            className="flex w-full items-center justify-center gap-2 rounded-full border border-green-300 bg-green-50 px-4 py-3 text-sm font-medium text-green-700 shadow-theme-xs hover:bg-green-100 hover:text-green-800 dark:border-green-700 dark:bg-green-800/20 dark:text-green-400 dark:hover:bg-green-800/30 lg:inline-flex lg:w-auto"
                            title="Restore Mapping"
                          >
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              className="w-5 h-5"
                              viewBox="0 0 24 24"
                              fill="currentColor"
                            >
                              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10c5.07 0 9.25-3.79 9.95-8.72.08-.54-.35-1.02-.9-1.02-.45 0-.84.33-.91.77C19.67 17.37 16.17 20.5 12 20.5c-4.69 0-8.5-3.81-8.5-8.5S7.31 3.5 12 3.5c2.35 0 4.47.96 5.97 2.5H15c-.55 0-1 .45-1 1s.45 1 1 1h5c.55 0 1-.45 1-1V2c0-.55-.45-1-1-1s-1 .45-1 1v2.11C17.83 2.84 15.07 2 12 2Z" />
                            </svg>
                          </button>
                        ) : (
                          // Show soft delete button for active mappings
                          <button
                            onClick={() => {
                              setSelectedMapping(MappingTable);
                              openSoftDeleteModal();
                            }}
                            className="flex w-full items-center justify-center gap-2 rounded-full border border-gray-300 bg-white px-4 py-3 text-sm font-medium text-gray-700 shadow-theme-xs hover:bg-gray-50 hover:text-gray-800 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-white/[0.03] dark:hover:text-gray-200 lg:inline-flex lg:w-auto"
                            title="Disable Mapping"
                          >
                            <svg
                              className="fill-current"
                              width="20"
                              height="20"
                              viewBox="0 0 20 20"
                              fill="none"
                              xmlns="http://www.w3.org/2000/svg"
                            >
                              <path
                                d="M7.5 3.333V2.5C7.5 1.57953 8.24619 0.833344 9.16667 0.833344H10.8333C11.7538 0.833344 12.5 1.57953 12.5 2.5V3.33334H16.6667C17.1269 3.33334 17.5 3.70643 17.5 4.16668C17.5 4.62692 17.1269 5.00001 16.6667 5.00001H3.33333C2.8731 5.00001 2.5 4.62692 2.5 4.16668C2.5 3.70643 2.8731 3.33334 3.33333 3.33334H7.5ZM4.16667 6.66668H15.8333L15.197 17.1803C15.1518 17.9369 14.5192 18.5417 13.7619 18.5417H6.23814C5.48083 18.5417 4.84823 17.9369 4.80302 17.1803L4.16667 6.66668Z"
                                fill=""
                              />
                            </svg>
                          </button>
                        )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </ComponentCard>
      </div>
      {/* Create Model */}
      <Modal isOpen={isCreateOpen} onClose={closeCreateModal} className="max-w-[800px] w-full m-4">
        <div className="relative flex flex-col w-full max-h-[90vh] p-4 overflow-y-auto bg-white rounded-3xl dark:bg-gray-900 lg:p-11">
          <div className="flex items-center justify-between px-2 pr-14 mb-6 shrink-0">
            <h4 className="inline-block mb-2 text-2xl font-semibold text-gray-800 dark:text-white/90">
              Create Mapping
            </h4>
            <Button size="sm" onClick={handleAI}>Regenerate with AI</Button>
          </div>

          {/* Tabs Header */}
        <div className="flex border-b border-gray-300 mb-4">
          <button
            className={`px-4 py-2 text-sm font-medium ${
              activeTab === "tab1" ? "border-b-2 border-blue-500 text-blue-600" : "text-gray-600"
            }`}
            onClick={() => setActiveTab("tab1")}
          >
            SOAP ↔ REST
          </button>
          <button
            className={`px-4 py-2 text-sm font-medium ${
              activeTab === "tab2" ? "border-b-2 border-blue-500 text-blue-600" : "text-gray-600"
            }`}
            onClick={() => setActiveTab("tab2")}
          >
            REST Source ↔ REST Destination
          </button>
          <button
            className={`px-4 py-2 text-sm font-medium ${
              activeTab === "tab3" ? "border-b-2 border-blue-500 text-blue-600" : "text-gray-600"
            }`}
            onClick={() => setActiveTab("tab3")}
          >
            MultiMapping
          </button>
        </div>

          <form className="flex flex-col flex-1 overflow-hidden">
            <div className="px-2 overflow-y-auto custom-scrollbar">

              {/* Shared General Fields */}
              <div className="grid grid-cols-1 gap-x-6 gap-y-5 lg:grid-cols-2 mb-6">
                <div>
                  <Label>Operation</Label>
                  <input
                    type="text"
                    value={createForm.operation}
                    onChange={(e) => {
                      setCreateForm({ ...createForm, operation: e.target.value });
                      if (createFormErrors.operation) {
                        setCreateFormErrors({ ...createFormErrors, operation: "" });
                      }
                    }}
                    placeholder="GetCustomers"
                    className={`h-11 w-[285px] rounded-lg border px-3 ${createFormErrors.operation ? 'border-red-500' : ''}`}
                  />
                  {createFormErrors.operation && (
                    <p className="text-red-500 text-sm mt-1">{createFormErrors.operation}</p>
                  )}
                </div>

                <div>
                  <Label>Version</Label>
                  <input
                    type="number"
                    value={createForm.version || 1}
                    onChange={(e) => {
                      setCreateForm({ ...createForm, version: parseInt(e.target.value) || 1 });
                      if (createFormErrors.version) {
                        setCreateFormErrors({ ...createFormErrors, version: "" });
                      }
                    }}
                    className={`h-11 w-[285px] rounded-lg border px-3 ${createFormErrors.version ? 'border-red-500' : ''}`}
                    min="1"
                  />
                  {createFormErrors.version && (
                    <p className="text-red-500 text-sm mt-1">{createFormErrors.version}</p>
                  )}
                </div>

                <div>
                  <Label>Status</Label>
                  <select
                    value={createForm.status}
                    onChange={(e) => {
                      setCreateForm({ ...createForm, status: e.target.value });
                      if (createFormErrors.status) {
                        setCreateFormErrors({ ...createFormErrors, status: "" });
                      }
                    }}
                    className={`h-11 w-[285px] rounded-lg border px-3 ${createFormErrors.status ? 'border-red-500' : ''}`}
                  >
                    <option value="Enabled">Enabled</option>
                    <option value="Disabled">Disabled</option>
                    <option value="Ready for Review">Ready for Review</option>
                  </select>
                  {createFormErrors.status && (
                    <p className="text-red-500 text-sm mt-1">{createFormErrors.status}</p>
                  )}
                </div>
              </div>

                {/* --- Tab 1: SOAP ↔ REST --- */}
                {activeTab === "tab1" && (
                <>
                  <div className="grid grid-cols-1 gap-x-6 gap-y-5 lg:grid-cols-2">

                    <div>
                      <Label>SOAP Endpoint</Label>
                      <input
                        type="text"
                        value={createForm.soap?.endpoint || ""}
                        onChange={(e) => {
                          updateCreateNested("soap", "endpoint", e.target.value);
                          if (createFormErrors.soapEndpoint) {
                            setCreateFormErrors({ ...createFormErrors, soapEndpoint: "" });
                          }
                        }}
                        placeholder="/GetCustomerList"
                        className={`h-11 w-[285px] rounded-lg border px-3 ${createFormErrors.soapEndpoint ? 'border-red-500' : ''}`}
                      />
                      {createFormErrors.soapEndpoint && (
                        <p className="text-red-500 text-sm mt-1">{createFormErrors.soapEndpoint}</p>
                      )}
                    </div>

                    <div>
                      <Label>REST Endpoint</Label>
                      <input
                        type="text"
                        value={createForm.rest?.endpoint || ""}
                        onChange={(e) => {
                          updateCreateNested("rest", "endpoint", e.target.value);
                          if (createFormErrors.restEndpoint) {
                            setCreateFormErrors({ ...createFormErrors, restEndpoint: "" });
                          }
                        }}
                        placeholder="/Customers"
                        className={`h-11 w-[285px] rounded-lg border px-3 ${createFormErrors.restEndpoint ? 'border-red-500' : ''}`}
                      />
                      {createFormErrors.restEndpoint && (
                        <p className="text-red-500 text-sm mt-1">{createFormErrors.restEndpoint}</p>
                      )}
                    </div>

                    <div>
                      <Label>SOAP Headers</Label>
                      <textarea
                        value={createForm.soap?.headers || ""}
                        onChange={(e) => updateCreateNested("soap", "headers", e.target.value)}
                        className="h-20 w-[285px] rounded-lg border px-3"
                      />
                    </div>

                    <div>
                      <Label>REST Headers</Label>
                      <textarea
                        value={createForm.rest?.headers || ""}
                        onChange={(e) => updateCreateNested("rest", "headers", e.target.value)}
                        className="h-20 w-[285px] rounded-lg border px-3"
                      />
                    </div>

                    <div>
                      <Label>SOAP Request Payload</Label>
                      <textarea
                        value={createForm.soap?.requestPayload || ""}
                        onChange={(e) => updateCreateNested("soap", "requestPayload", e.target.value)}
                        className="h-20 w-[285px] rounded-lg border px-3"
                      />
                    </div>

                    <div>
                      <Label>REST Request Payload</Label>
                      <textarea
                        value={createForm.rest?.requestPayload || ""}
                        onChange={(e) => updateCreateNested("rest", "requestPayload", e.target.value)}
                        className="h-20 w-[285px] rounded-lg border px-3"
                      />
                    </div>

                    <div>
                      <Label>SOAP Response Payload</Label>
                      <textarea
                        value={createForm.soap?.responsePayload || ""}
                        onChange={(e) => updateCreateNested("soap", "responsePayload", e.target.value)}
                        className="h-20 w-[285px] rounded-lg border px-3"
                      />
                    </div>

                    <div>
                      <Label>REST Response Payload</Label>
                      <textarea
                        value={createForm.rest?.responsePayload || ""}
                        onChange={(e) => updateCreateNested("rest", "responsePayload", e.target.value)}
                        className="h-20 w-[285px] rounded-lg border px-3"
                      />
                    </div>
                  </div>
                </>
              )}

                {/* --- Tab 2: REST Source ↔ REST Destination --- */}
                {activeTab === "tab2" && (
                <>
                  <div className="grid grid-cols-1 gap-x-6 gap-y-5 lg:grid-cols-2">

                    <div>
                      <Label>REST Source Endpoint</Label>
                      <input
                        type="text"
                        value={createForm.restSource?.endpoint || ""}
                        onChange={(e) => {
                          updateCreateNested("restSource", "endpoint", e.target.value);
                          if (createFormErrors.restSourceEndpoint) {
                            setCreateFormErrors({ ...createFormErrors, restSourceEndpoint: "" });
                          }
                        }}
                        placeholder="/SourceCustomers"
                        className={`h-11 w-[285px] rounded-lg border px-3 ${createFormErrors.restSourceEndpoint ? 'border-red-500' : ''}`}
                      />
                      {createFormErrors.restSourceEndpoint && (
                        <p className="text-red-500 text-sm mt-1">{createFormErrors.restSourceEndpoint}</p>
                      )}
                    </div>

                    <div>
                      <Label>REST Destination Endpoint</Label>
                      <input
                        type="text"
                        value={createForm.restDestination?.endpoint || ""}
                        onChange={(e) => {
                          updateCreateNested("restDestination", "endpoint", e.target.value);
                          if (createFormErrors.restDestinationEndpoint) {
                            setCreateFormErrors({ ...createFormErrors, restDestinationEndpoint: "" });
                          }
                        }}
                        placeholder="/DestinationCustomers"
                        className={`h-11 w-[285px] rounded-lg border px-3 ${createFormErrors.restDestinationEndpoint ? 'border-red-500' : ''}`}
                      />
                      {createFormErrors.restDestinationEndpoint && (
                        <p className="text-red-500 text-sm mt-1">{createFormErrors.restDestinationEndpoint}</p>
                      )}
                    </div>

                    <div>
                      <Label>REST Source Headers</Label>
                      <textarea
                        value={createForm.restSource?.headers || ""}
                        onChange={(e) => updateCreateNested("restSource", "headers", e.target.value)}
                        className="h-20 w-[285px] rounded-lg border px-3"
                      />
                    </div>

                    <div>
                      <Label>REST Destination Headers</Label>
                      <textarea
                        value={createForm.restDestination?.headers || ""}
                        onChange={(e) => updateCreateNested("restDestination", "headers", e.target.value)}
                        className="h-20 w-[285px] rounded-lg border px-3"
                      />
                    </div>

                    <div>
                      <Label>REST Source Request Payload</Label>
                      <textarea
                        value={createForm.restSource?.requestPayload || ""}
                        onChange={(e) => updateCreateNested("restSource", "requestPayload", e.target.value)}
                        className="h-20 w-[285px] rounded-lg border px-3"
                      />
                    </div>

                    <div>
                      <Label>REST Destination Request Payload</Label>
                      <textarea
                        value={createForm.restDestination?.requestPayload || ""}
                        onChange={(e) => updateCreateNested("restDestination", "requestPayload", e.target.value)}
                        className="h-20 w-[285px] rounded-lg border px-3"
                      />
                    </div>
                    <div>
                      <Label>REST Source Response Payload</Label>
                      <textarea
                        value={createForm.restSource?.responsePayload || ""}
                        onChange={(e) => updateCreateNested("restSource", "responsePayload", e.target.value)}
                        className="h-20 w-[285px] rounded-lg border px-3"
                      />
                    </div>

                    <div>
                      <Label>REST Destination Response Payload</Label>
                      <textarea
                        value={createForm.restDestination?.responsePayload || ""}
                        onChange={(e) => updateCreateNested("restDestination", "responsePayload", e.target.value)}
                        className="h-20 w-[285px] rounded-lg border px-3"
                      />
                    </div>
                  </div>
                </>
              )}

                {/* --- Tab 3: MultiMapping (One SOAP with Multiple REST) --- */}
                {activeTab === "tab3" && (
                <>
                  <div className="grid grid-cols-1 gap-x-6 gap-y-5 lg:grid-cols-2">

                    <div>
                      <Label>SOAP Endpoint</Label>
                      <input
                        type="text"
                        value={createForm.soap?.endpoint || ""}
                        onChange={(e) => {
                          updateCreateNested("soap", "endpoint", e.target.value);
                          if (createFormErrors.soapEndpoint) {
                            setCreateFormErrors({ ...createFormErrors, soapEndpoint: "" });
                          }
                        }}
                        placeholder="/GetCustomerList"
                        className={`h-11 w-[285px] rounded-lg border px-3 ${createFormErrors.soapEndpoint ? 'border-red-500' : ''}`}
                      />
                      {createFormErrors.soapEndpoint && (
                        <p className="text-red-500 text-sm mt-1">{createFormErrors.soapEndpoint}</p>
                      )}
                    </div>

                    <div>
                      <Label>REST Endpoints</Label>
                      <div className="space-y-2">
                        {restEndpoints.map((rest, index) => (
                          <div key={index} className="flex items-center gap-2 p-2 border rounded-lg">
                            <span className="text-sm text-gray-600 flex-1">
                              {rest.endpoint || `REST Endpoint ${index + 1}`}
                            </span>
                            <button
                              type="button"
                              onClick={() => openRestModal(index)}
                              className="px-2 py-1 text-xs bg-blue-100 text-blue-600 rounded hover:bg-blue-200"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteRestConfig(index)}
                              className="px-2 py-1 text-xs bg-red-100 text-red-600 rounded hover:bg-red-200"
                            >
                              Delete
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => openRestModal()}
                          className="w-full p-2 border-2 border-dashed border-gray-300 rounded-lg text-gray-500 hover:border-blue-400 hover:text-blue-600"
                        >
                          + Add REST Endpoint
                        </button>
                      </div>
                      {createFormErrors.restEndpoints && (
                        <p className="text-red-500 text-sm mt-1">{createFormErrors.restEndpoints}</p>
                      )}
                    </div>

                    <div>
                      <Label>SOAP Headers</Label>
                      <textarea
                        value={createForm.soap?.headers || ""}
                        onChange={(e) => updateCreateNested("soap", "headers", e.target.value)}
                        className="h-20 w-[285px] rounded-lg border px-3"
                      />
                    </div>

                    <div>
                      <Label>SOAP Request Payload</Label>
                      <textarea
                        value={createForm.soap?.requestPayload || ""}
                        onChange={(e) => updateCreateNested("soap", "requestPayload", e.target.value)}
                        className="h-20 w-[285px] rounded-lg border px-3"
                      />
                    </div>

                    <div>
                      <Label>SOAP Response Payload</Label>
                      <textarea
                        value={createForm.soap?.responsePayload || ""}
                        onChange={(e) => updateCreateNested("soap", "responsePayload", e.target.value)}
                        className="h-20 w-[285px] rounded-lg border px-3"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Footer Buttons */}
            <div className="flex items-center gap-3 px-2 mt-6 shrink-0 lg:justify-end">
              <Button type="button" onClick={() => {
                setCreateFormErrors({});
                closeCreateModal();
              }}>Close</Button>
              <Button type="button" onClick={handleCreateConfirm}>Save mapping</Button>
            </div>
          </form>
        </div>
      </Modal>


      {/* Edit Modal */}
      <Modal isOpen={isEditOpen} onClose={closeEditModal} className="max-w-[700px] m-4">
        <div className="relative w-full p-4 overflow-y-auto bg-white no-scrollbar rounded-3xl dark:bg-gray-900 lg:p-11">
          <div className="flex items-center justify-between px-2 pr-14 mb-6">
            <h4 className="inline-block mb-2 text-2xl font-semibold text-gray-800 dark:text-white/90">
              Edit Mapping
            </h4>
            <Button size="sm" onClick={handleAI}>Regenerate with AI</Button>
          </div>

          <form className="flex flex-col">
            <div className="px-2 overflow-y-auto custom-scrollbar">
              <div className="grid grid-cols-1 gap-x-6 gap-y-5 lg:grid-cols-2 mb-6">
                {/* Shared General Fields */}
                <div>
                  <Label>Operation</Label>
                  <input
                    type="text"
                    value={editForm?.operation || ""}
                    onChange={(e) => {
                      setEditForm({ ...editForm!, operation: e.target.value });
                      if (editFormErrors.operation) {
                        setEditFormErrors({ ...editFormErrors, operation: "" });
                      }
                    }}
                    placeholder="GetCustomers"
                    className={`h-11 w-[285px] rounded-lg border px-3 ${editFormErrors.operation ? 'border-red-500' : ''}`}
                  />
                  {editFormErrors.operation && (
                    <p className="text-red-500 text-sm mt-1">{editFormErrors.operation}</p>
                  )}
                </div>

                <div>
                  <Label>Version</Label>
                  <input
                    type="number"
                    value={editForm?.version || 1}
                    onChange={(e) => {
                      setEditForm({ ...editForm!, version: parseInt(e.target.value) || 1 });
                      if (editFormErrors.version) {
                        setEditFormErrors({ ...editFormErrors, version: "" });
                      }
                    }}
                    className={`h-11 w-[285px] rounded-lg border px-3 ${editFormErrors.version ? 'border-red-500' : ''}`}
                    min="1"
                  />
                  {editFormErrors.version && (
                    <p className="text-red-500 text-sm mt-1">{editFormErrors.version}</p>
                  )}
                </div>

                <div>
                  <Label>Status</Label>
                  <select
                    value={editForm?.status || ""}
                    onChange={(e) => {
                      setEditForm({ ...editForm!, status: e.target.value });
                      if (editFormErrors.status) {
                        setEditFormErrors({ ...editFormErrors, status: "" });
                      }
                    }}
                    className={`h-11 w-[285px] rounded-lg border px-3 ${editFormErrors.status ? 'border-red-500' : ''}`}
                  >
                    <option value="Enabled">Enabled</option>
                    <option value="Disabled">Disabled</option>
                    <option value="Ready for Review">Ready for Review</option>
                  </select>
                  {editFormErrors.status && (
                    <p className="text-red-500 text-sm mt-1">{editFormErrors.status}</p>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 gap-x-6 gap-y-5 lg:grid-cols-2">
                {/* Tab1 Fields (SOAP↔REST) */}
                {editForm?.soap?.endpoint || editForm?.rest?.endpoint ? (
                  <>
                    <div>
                      <Label>SOAP Endpoint</Label>
                      <input
                        type="text"
                        value={editForm?.soap?.endpoint || ""}
                        onChange={(e) => {
                          updateNested("soap", "endpoint", e.target.value);
                          if (editFormErrors.soapEndpoint) {
                            setEditFormErrors({ ...editFormErrors, soapEndpoint: "" });
                          }
                        }}
                        placeholder="/GetCustomerList"
                        className={`h-11 w-[285px] rounded-lg border px-3 ${editFormErrors.soapEndpoint ? 'border-red-500' : ''}`}
                      />
                      {editFormErrors.soapEndpoint && (
                        <p className="text-red-500 text-sm mt-1">{editFormErrors.soapEndpoint}</p>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <Label>REST Endpoints</Label>
                      </div>
                      {!isEditMultipleRestMode ? (
                        // Single REST endpoint template
                        <input
                          type="text"
                          value={editForm?.rest?.endpoint || ""}
                          onChange={(e) => {
                            updateNested("rest", "endpoint", e.target.value);
                            // Also update the first REST endpoint in the array to keep them in sync
                            if (editRestEndpoints.length > 0) {
                              const updatedEndpoints = [...editRestEndpoints];
                              updatedEndpoints[0] = { ...updatedEndpoints[0], endpoint: e.target.value };
                              setEditRestEndpoints(updatedEndpoints);
                            }
                            if (editFormErrors.restEndpoint) {
                              setEditFormErrors({ ...editFormErrors, restEndpoint: "" });
                            }
                          }}
                          placeholder="/Customers"
                          className={`h-11 w-[285px] rounded-lg border px-3 ${editFormErrors.restEndpoint ? 'border-red-500' : ''}`}
                        />
                      ) : (
                        // Multiple REST endpoints template (cascading dropdown)
                        <div className="space-y-2">
                          {editRestEndpoints.map((rest, index) => (
                            <div key={index} className="flex items-center gap-2 p-2 border rounded-lg">
                              <span className="text-sm text-gray-600 flex-1">
                                {rest.endpoint || `REST Endpoint ${index + 1}`}
                              </span>
                              <button
                                type="button"
                                onClick={() => openEditRestModal(index)}
                                className="px-2 py-1 text-xs bg-blue-100 text-blue-600 rounded hover:bg-blue-200"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteEditRestConfig(index)}
                                className="px-2 py-1 text-xs bg-red-100 text-red-600 rounded hover:bg-red-200"
                              >
                                Delete
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() => openEditRestModal()}
                            className="w-full p-2 border-2 border-dashed border-gray-300 rounded-lg text-gray-500 hover:border-blue-400 hover:text-blue-600"
                          >
                            + Add REST Endpoint
                          </button>
                        </div>
                      )}
                      {editFormErrors.restEndpoint && (
                        <p className="text-red-500 text-sm mt-1">{editFormErrors.restEndpoint}</p>
                      )}
                    </div>

                    <div>
                      <Label>SOAP Headers</Label>
                      <textarea
                        value={editForm?.soap?.headers || ""}
                        onChange={(e) => updateNested("soap", "headers", e.target.value)}
                        className="h-20 w-[285px] rounded-lg border px-3"
                      />
                    </div>

                    {!isEditMultipleRestMode && (
                      <div>
                        <Label>REST Headers</Label>
                        <textarea
                          value={editForm?.rest?.headers || ""}
                          onChange={(e) => {
                            updateNested("rest", "headers", e.target.value);
                            // Also update the first REST endpoint in the array to keep them in sync
                            if (editRestEndpoints.length > 0) {
                              const updatedEndpoints = [...editRestEndpoints];
                              updatedEndpoints[0] = { ...updatedEndpoints[0], headers: e.target.value };
                              setEditRestEndpoints(updatedEndpoints);
                            }
                          }}
                          className="h-20 w-[285px] rounded-lg border px-3"
                        />
                      </div>
                    )}

                    <div>
                      <Label>SOAP Request Payload</Label>
                      <textarea
                        value={editForm?.soap?.requestPayload || ""}
                        onChange={(e) => updateNested("soap", "requestPayload", e.target.value)}
                        className="h-20 w-[285px] rounded-lg border px-3"
                      />
                    </div>

                    {!isEditMultipleRestMode && (
                      <div>
                        <Label>REST Request Payload</Label>
                        <textarea
                          value={editForm?.rest?.requestPayload || ""}
                          onChange={(e) => {
                            updateNested("rest", "requestPayload", e.target.value);
                            // Also update the first REST endpoint in the array to keep them in sync
                            if (editRestEndpoints.length > 0) {
                              const updatedEndpoints = [...editRestEndpoints];
                              updatedEndpoints[0] = { ...updatedEndpoints[0], requestPayload: e.target.value };
                              setEditRestEndpoints(updatedEndpoints);
                            }
                          }}
                          className="h-20 w-[285px] rounded-lg border px-3"
                        />
                      </div>
                    )}

                    <div>
                      <Label>SOAP Response Payload</Label>
                      <textarea
                        value={editForm?.soap?.responsePayload || ""}
                        onChange={(e) => updateNested("soap", "responsePayload", e.target.value)}
                        className="h-20 w-[285px] rounded-lg border px-3"
                      />
                    </div>

                    {!isEditMultipleRestMode && (
                      <div>
                        <Label>REST Response Payload</Label>
                        <textarea
                          value={editForm?.rest?.responsePayload || ""}
                          onChange={(e) => {
                            updateNested("rest", "responsePayload", e.target.value);
                            // Also update the first REST endpoint in the array to keep them in sync
                            if (editRestEndpoints.length > 0) {
                              const updatedEndpoints = [...editRestEndpoints];
                              updatedEndpoints[0] = { ...updatedEndpoints[0], responsePayload: e.target.value };
                              setEditRestEndpoints(updatedEndpoints);
                            }
                          }}
                          className="h-20 w-[285px] rounded-lg border px-3"
                        />
                      </div>
                    )}
                  </>
                ) : null}

                {/* Tab2 Fields (REST Source↔REST Destination) */}
                {editForm?.restSource?.endpoint || editForm?.restDestination?.endpoint ? (
                  <>
                    <div>
                      <Label>REST Source Endpoint</Label>
                      <input
                        type="text"
                        value={editForm?.restSource?.endpoint || ""}
                        onChange={(e) => {
                          updateNested("restSource", "endpoint", e.target.value);
                          if (editFormErrors.restSourceEndpoint) {
                            setEditFormErrors({ ...editFormErrors, restSourceEndpoint: "" });
                          }
                        }}
                        placeholder="/SourceCustomers"
                        className={`h-11 w-[285px] rounded-lg border px-3 ${editFormErrors.restSourceEndpoint ? 'border-red-500' : ''}`}
                      />
                      {editFormErrors.restSourceEndpoint && (
                        <p className="text-red-500 text-sm mt-1">{editFormErrors.restSourceEndpoint}</p>
                      )}
                    </div>

                    <div>
                      <Label>REST Destination Endpoint</Label>
                      <input
                        type="text"
                        value={editForm?.restDestination?.endpoint || ""}
                        onChange={(e) => {
                          updateNested("restDestination", "endpoint", e.target.value);
                          if (editFormErrors.restDestinationEndpoint) {
                            setEditFormErrors({ ...editFormErrors, restDestinationEndpoint: "" });
                          }
                        }}
                        placeholder="/DestinationCustomers"
                        className={`h-11 w-[285px] rounded-lg border px-3 ${editFormErrors.restDestinationEndpoint ? 'border-red-500' : ''}`}
                      />
                      {editFormErrors.restDestinationEndpoint && (
                        <p className="text-red-500 text-sm mt-1">{editFormErrors.restDestinationEndpoint}</p>
                      )}
                    </div>

                    <div>
                      <Label>REST Source Headers</Label>
                      <textarea
                        value={editForm?.restSource?.headers || ""}
                        onChange={(e) => updateNested("restSource", "headers", e.target.value)}
                        className="h-20 w-[285px] rounded-lg border px-3"
                      />
                    </div>

                    <div>
                      <Label>REST Destination Headers</Label>
                      <textarea
                        value={editForm?.restDestination?.headers || ""}
                        onChange={(e) => updateNested("restDestination", "headers", e.target.value)}
                        className="h-20 w-[285px] rounded-lg border px-3"
                      />
                    </div>

                    <div>
                      <Label>REST Source Request Payload</Label>
                      <textarea
                        value={editForm?.restSource?.requestPayload || ""}
                        onChange={(e) => updateNested("restSource", "requestPayload", e.target.value)}
                        className="h-20 w-[285px] rounded-lg border px-3"
                      />
                    </div>

                    <div>
                      <Label>REST Destination Request Payload</Label>
                      <textarea
                        value={editForm?.restDestination?.requestPayload || ""}
                        onChange={(e) => updateNested("restDestination", "requestPayload", e.target.value)}
                        className="h-20 w-[285px] rounded-lg border px-3"
                      />
                    </div>
                    <div>
                      <Label>REST Source Response Payload</Label>
                      <textarea
                        value={editForm?.restSource?.responsePayload || ""}
                        onChange={(e) => updateNested("restSource", "responsePayload", e.target.value)}
                        className="h-20 w-[285px] rounded-lg border px-3"
                      />
                    </div>

                    <div>
                      <Label>REST Destination Response Payload</Label>
                      <textarea
                        value={editForm?.restDestination?.responsePayload || ""}
                        onChange={(e) => updateNested("restDestination", "responsePayload", e.target.value)}
                        className="h-20 w-[285px] rounded-lg border px-3"
                      />
                    </div>
                  </>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-3 px-2 mt-6 lg:justify-end">
              <Button type="button" onClick={() => {
                setEditFormErrors({});
                closeEditModal();
              }}>Close</Button>
              <Button type="button" onClick={handleEditConfirm}>Save mapping</Button>
            </div>
          </form>
        </div>
      </Modal>

             {/* Soft Delete Confirmation Modal */}
       <Modal isOpen={isSoftDeleteOpen} onClose={closeSoftDeleteModal} className="max-w-sm m-4">
         <div className="p-6 bg-white rounded-3xl dark:bg-gray-900">
           <h4 className="text-lg font-semibold mb-4 text-orange-600">Disable Mapping</h4>
           <p className="text-gray-600 mb-4">
             This will disable the mapping and hide it from active operations. 
             The mapping will be permanently deleted after 30 days if not restored.
           </p>
           <div className="flex justify-end gap-3">
             <Button size="sm" variant="outline" onClick={closeSoftDeleteModal}>Cancel</Button>
             <Button size="sm" variant="primary" onClick={handleSoftDeleteConfirm} className="bg-orange-500 hover:bg-orange-600">Disable</Button>
           </div>
         </div>
       </Modal>

       {/* Preview Modal for Deleted Mappings */}
       <Modal isOpen={isPreviewOpen} onClose={closePreviewModal} className="max-w-[700px] m-4">
         <div className="relative w-full p-4 overflow-y-auto bg-white no-scrollbar rounded-3xl dark:bg-gray-900 lg:p-11">
           <div className="flex items-center justify-between px-2 pr-14 mb-6">
             <h4 className="inline-block mb-2 text-2xl font-semibold text-gray-800 dark:text-white/90">
               Preview Mapping (Read Only)
             </h4>
           </div>

           <div className="px-2 overflow-y-auto custom-scrollbar">
             <div className="grid grid-cols-1 gap-x-6 gap-y-5 lg:grid-cols-2 mb-6">
               {/* General Fields */}
               <div>
                 <Label>Operation</Label>
                 <div className="h-11 w-[285px] rounded-lg border px-3 py-2 bg-gray-50 text-gray-700">
                   {editForm?.operation || ""}
                 </div>
               </div>

               <div>
                 <Label>Version</Label>
                 <div className="h-11 w-[285px] rounded-lg border px-3 py-2 bg-gray-50 text-gray-700">
                   {editForm?.version || ""}
                 </div>
               </div>

               <div>
                 <Label>Status</Label>
                 <div className="h-11 w-[285px] rounded-lg border px-3 py-2 bg-gray-50 text-gray-700">
                   {editForm?.status || ""}
                 </div>
               </div>
             </div>

             {/* SOAP Configuration */}
             {editForm?.soap?.endpoint && (
               <div className="grid grid-cols-1 gap-x-6 gap-y-5 lg:grid-cols-2 mb-6">
                 <div>
                   <Label>SOAP Endpoint</Label>
                   <div className="h-11 w-[285px] rounded-lg border px-3 py-2 bg-gray-50 text-gray-700">
                     {editForm.soap.endpoint}
                   </div>
                 </div>

                 <div>
                   <Label>REST Endpoint</Label>
                   <div className="h-11 w-[285px] rounded-lg border px-3 py-2 bg-gray-50 text-gray-700">
                     {editForm.rest?.endpoint || 'No endpoint'}
                   </div>
                 </div>

                 <div>
                   <Label>SOAP Headers</Label>
                   <div className="h-20 w-[285px] rounded-lg border px-3 py-2 bg-gray-50 text-gray-700">
                     {editForm.soap?.headers}
                   </div>
                 </div>

                 <div>
                   <Label>REST Headers</Label>
                   <div className="h-20 w-[285px] rounded-lg border px-3 py-2 bg-gray-50 text-gray-700">
                     {editForm.rest?.headers}
                   </div>
                 </div>

                 <div>
                   <Label>SOAP Request Payload</Label>
                   <div className="h-20 w-[285px] rounded-lg border px-3 py-2 bg-gray-50 text-gray-700">
                     {editForm.soap?.requestPayload}
                   </div>
                 </div>

                 <div>
                   <Label>REST Request Payload</Label>
                   <div className="h-20 w-[285px] rounded-lg border px-3 py-2 bg-gray-50 text-gray-700">
                     {editForm.rest?.requestPayload}
                   </div>
                 </div>

                 <div>
                   <Label>SOAP Response Payload</Label>
                   <div className="h-20 w-[285px] rounded-lg border px-3 py-2 bg-gray-50 text-gray-700">
                     {editForm.soap?.responsePayload}
                   </div>
                 </div>

                 <div>
                   <Label>REST Response Payload</Label>
                   <div className="h-20 w-[285px] rounded-lg border px-3 py-2 bg-gray-50 text-gray-700">
                     {editForm.rest?.responsePayload}
                   </div>
                 </div>
               </div>
             )}

             {/* REST Source/Destination Configuration */}
             {editForm?.restSource?.endpoint && (
               <div className="grid grid-cols-1 gap-x-6 gap-y-5 lg:grid-cols-2">
                 <div>
                   <Label>REST Source Endpoint</Label>
                   <div className="h-11 w-[285px] rounded-lg border px-3 py-2 bg-gray-50 text-gray-700">
                     {editForm.restSource.endpoint}
                   </div>
                 </div>

                 <div>
                   <Label>REST Destination Endpoint</Label>
                   <div className="h-11 w-[285px] rounded-lg border px-3 py-2 bg-gray-50 text-gray-700">
                     {editForm.restDestination?.endpoint}
                   </div>
                 </div>

                 <div>
                   <Label>REST Source Headers</Label>
                   <div className="h-20 w-[285px] rounded-lg border px-3 py-2 bg-gray-50 text-gray-700">
                     {editForm.restSource?.headers}
                   </div>
                 </div>

                 <div>
                   <Label>REST Destination Headers</Label>
                   <div className="h-20 w-[285px] rounded-lg border px-3 py-2 bg-gray-50 text-gray-700">
                     {editForm.restDestination?.headers}
                   </div>
                 </div>

                 <div>
                   <Label>REST Source Request Payload</Label>
                   <div className="h-20 w-[285px] rounded-lg border px-3 py-2 bg-gray-50 text-gray-700">
                     {editForm.restSource?.requestPayload}
                   </div>
                 </div>

                 <div>
                   <Label>REST Destination Request Payload</Label>
                   <div className="h-20 w-[285px] rounded-lg border px-3 py-2 bg-gray-50 text-gray-700">
                     {editForm.restDestination?.requestPayload}
                   </div>
                 </div>

                 <div>
                   <Label>REST Source Response Payload</Label>
                   <div className="h-20 w-[285px] rounded-lg border px-3 py-2 bg-gray-50 text-gray-700">
                     {editForm.restSource?.responsePayload}
                   </div>
                 </div>

                 <div>
                   <Label>REST Destination Response Payload</Label>
                   <div className="h-20 w-[285px] rounded-lg border px-3 py-2 bg-gray-50 text-gray-700">
                     {editForm.restDestination?.responsePayload}
                   </div>
                 </div>
               </div>
             )}
           </div>

           <div className="flex items-center gap-3 px-2 mt-6 lg:justify-end">
             <Button type="button" onClick={closePreviewModal}>Close</Button>
           </div>
         </div>
       </Modal>

       {/* REST Endpoint Modal */}
       <Modal isOpen={isRestModalOpen} onClose={closeRestModal} className="max-w-[700px] m-4">
         <div className="relative w-full max-h-[90vh] p-6 bg-white rounded-3xl dark:bg-gray-900">
           <div className="flex items-center justify-between mb-6">
             <h4 className="text-2xl font-semibold text-gray-800 dark:text-white/90">
               {editingRestIndex !== null ? 'Edit REST Endpoint' : 'Add REST Endpoint'}
             </h4>
           </div>

           <form className="flex flex-col h-full">
             <div className="flex-1 overflow-y-auto">
               <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                 <div className="space-y-2">
                   <Label>REST Endpoint</Label>
                   <input
                     type="text"
                     value={currentRestConfig.endpoint}
                     onChange={(e) => {
                       setCurrentRestConfig({ ...currentRestConfig, endpoint: e.target.value });
                       if (restModalErrors.endpoint) {
                         setRestModalErrors({ ...restModalErrors, endpoint: "" });
                       }
                     }}
                     placeholder="/Customers"
                     className={`w-full h-11 rounded-lg border px-3 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent ${restModalErrors.endpoint ? 'border-red-500' : 'border-gray-300'}`}
                   />
                   {restModalErrors.endpoint && (
                     <p className="text-red-500 text-sm">{restModalErrors.endpoint}</p>
                   )}
                 </div>

                 <div className="space-y-2">
                   <Label>Headers</Label>
                   <textarea
                     value={currentRestConfig.headers}
                     onChange={(e) => setCurrentRestConfig({ ...currentRestConfig, headers: e.target.value })}
                     placeholder="Enter headers (JSON format)"
                     className="w-full h-20 rounded-lg border border-gray-300 px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                   />
                 </div>

                 <div className="space-y-2">
                   <Label>Request Payload</Label>
                   <textarea
                     value={currentRestConfig.requestPayload}
                     onChange={(e) => setCurrentRestConfig({ ...currentRestConfig, requestPayload: e.target.value })}
                     placeholder="Enter request payload"
                     className="w-full h-20 rounded-lg border border-gray-300 px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                   />
                 </div>

                 <div className="space-y-2">
                   <Label>Response Payload</Label>
                   <textarea
                     value={currentRestConfig.responsePayload}
                     onChange={(e) => setCurrentRestConfig({ ...currentRestConfig, responsePayload: e.target.value })}
                     placeholder="Enter response payload"
                     className="w-full h-20 rounded-lg border border-gray-300 px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                   />
                 </div>
               </div>
             </div>

             <div className="flex items-center justify-end gap-3 mt-6 pt-4 border-t border-gray-200">
               <Button type="button" onClick={closeRestModal} className="px-6 py-2">Cancel</Button>
               <Button type="button" onClick={saveRestConfig} className="px-6 py-2">Save</Button>
             </div>
           </form>
         </div>
       </Modal>

       {/* Edit REST Endpoint Modal */}
       <Modal isOpen={isEditRestModalOpen} onClose={closeEditRestModal} className="max-w-[700px] m-4">
         <div className="relative w-full max-h-[90vh] p-6 bg-white rounded-3xl dark:bg-gray-900">
           <div className="flex items-center justify-between mb-6">
             <h4 className="text-2xl font-semibold text-gray-800 dark:text-white/90">
               {editingEditRestIndex !== null ? 'Edit REST Endpoint' : 'Add REST Endpoint'}
             </h4>
           </div>

           <form className="flex flex-col h-full">
             <div className="flex-1 overflow-y-auto">
               <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                 <div className="space-y-2">
                   <Label>REST Endpoint</Label>
                   <input
                     type="text"
                     value={currentEditRestConfig.endpoint}
                     onChange={(e) => {
                       setCurrentEditRestConfig({ ...currentEditRestConfig, endpoint: e.target.value });
                       if (editRestModalErrors.endpoint) {
                         setEditRestModalErrors({ ...editRestModalErrors, endpoint: "" });
                       }
                     }}
                     placeholder="/Customers"
                     className={`w-full h-11 rounded-lg border px-3 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent ${editRestModalErrors.endpoint ? 'border-red-500' : 'border-gray-300'}`}
                   />
                   {editRestModalErrors.endpoint && (
                     <p className="text-red-500 text-sm">{editRestModalErrors.endpoint}</p>
                   )}
                 </div>

                 <div className="space-y-2">
                   <Label>Headers</Label>
                   <textarea
                     value={currentEditRestConfig.headers}
                     onChange={(e) => setCurrentEditRestConfig({ ...currentEditRestConfig, headers: e.target.value })}
                     placeholder="Enter headers (JSON format)"
                     className="w-full h-20 rounded-lg border border-gray-300 px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                   />
                 </div>

                 <div className="space-y-2">
                   <Label>Request Payload</Label>
                   <textarea
                     value={currentEditRestConfig.requestPayload}
                     onChange={(e) => setCurrentEditRestConfig({ ...currentEditRestConfig, requestPayload: e.target.value })}
                     placeholder="Enter request payload"
                     className="w-full h-20 rounded-lg border border-gray-300 px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                   />
                 </div>

                 <div className="space-y-2">
                   <Label>Response Payload</Label>
                   <textarea
                     value={currentEditRestConfig.responsePayload}
                     onChange={(e) => setCurrentEditRestConfig({ ...currentEditRestConfig, responsePayload: e.target.value })}
                     placeholder="Enter response payload"
                     className="w-full h-20 rounded-lg border border-gray-300 px-3 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                   />
                 </div>
               </div>
             </div>

             <div className="flex items-center justify-end gap-3 mt-6 pt-4 border-t border-gray-200">
               <Button type="button" onClick={closeEditRestModal} className="px-6 py-2">Cancel</Button>
               <Button type="button" onClick={saveEditRestConfig} className="px-6 py-2">Save</Button>
             </div>
           </form>
         </div>
       </Modal>
    </>
  );
}
