.. _task-resources:

################
 Task Resources
################

The **Resources** tab shows task CPU, memory, assigned GPU metrics, and allocation
lifetimes inside the Determined WebUI. Trial details include the tab; task logs link to a
dedicated resource page. Use **Sharing** in the job menu to set **Resources** to **Everyone**
or **Owner only**. Sharing requires a visible title, task read access and permission from the
cluster policy and the owner's **Job Privacy** settings. These rules apply to measurements
and the allocation list on the Resources page. See :doc:`/maintenance/job-privacy`.

The ordinary ``GetTask`` and ``GetAllocation`` APIs retain their existing permissions. Readers of
a shared task can still see scheduling records, including allocation IDs, states, slots and
start and end times.

Choose **View Resources** from a task row's action menu, an experiment's action menu, or a
supported job's action menu under **Cluster > Resource Pool > Active Tasks**. Task entries open
that task directly. Experiment entries open a Trial selector so multiple Trials are not silently
combined or reduced to an arbitrary Trial. Generic Tasks in the cluster queue link to their own
resource page. External jobs and entries without a visible entity ID do not offer this action.
These actions appear only when task resource monitoring is enabled.

Enable the integration in the master configuration and restart the master:

.. code:: yaml

   integrations:
     task_resources:
       prometheus_url: http://prometheus:9090
       det_cluster: lab-a

The Prometheus URL is a server-side HTTP or HTTPS origin. Credentials, subpaths, query strings,
and fragments are not supported. The master must be able to reach that origin directly;
redirects and environment HTTP proxies are disabled. The URL is never returned to the browser.
Protect Prometheus on the private monitoring network. This integration does not create a new
Prometheus instance or change its storage.

Metric Collection
=================

The master queries a fixed set of series, which any Prometheus that provides them can serve:

-  Three ownership recording rules, each with the labels ``det_cluster``, ``task_id`` and
   ``allocation_id`` and the value 1: ``det:allocation_task:info`` while an allocation runs,
   ``det:runtime_task:info`` with each of its containers' ``container_runtime_id``, and
   ``det:gpu_task:info`` with each of its GPUs' ``gpu_uuid``. The rules join the mappings that the
   master exports on ``/prom/det-state-metrics`` (see :ref:`prometheus-grafana`).

-  cAdvisor's ``container_cpu_usage_seconds_total``, ``container_memory_working_set_bytes`` and
   ``container_memory_rss`` with ``job="cadvisor"`` and the labels ``det_cluster``,
   ``container_runtime_id`` and ``node``. The CPU query reads only the aggregate samples, whose
   ``cpu`` label is absent, empty or ``total`` (``cpu=~"^(total)?$"``), so per-core samples are not
   read.

-  DCGM-Exporter's ``DCGM_FI_DEV_GPU_UTIL``, ``DCGM_FI_DEV_FB_USED``, ``DCGM_FI_DEV_POWER_USAGE``
   and ``DCGM_FI_DEV_GPU_TEMP`` with ``job="dcgm"`` and the labels ``det_cluster``, ``gpu_uuid`` and
   ``node``, the GPU's host, which the response reports and by which the legend groups an
   allocation's GPUs before numbering them; the legend also reads their ``pci_bus_id``, ``gpu`` and
   ``modelName``.

-  For the GPU health view of agents (:ref:`agent-gpu-xids`), DCGM-Exporter's
   ``DCGM_EXP_XID_ERRORS_COUNT`` with the same job and labels and ``xid``, which the exporter's
   counters file must enable.

The ``det_cluster`` label must match ``integrations.task_resources.det_cluster``. The Kubernetes
dashboard's pod-label schema alone does not satisfy this contract. To build the monitoring stack,
see the official documentation of `Prometheus recording rules
<https://prometheus.io/docs/prometheus/latest/configuration/recording_rules/>`__, `cAdvisor
<https://github.com/google/cadvisor>`__, `DCGM-Exporter <https://github.com/NVIDIA/dcgm-exporter>`__
and `Grafana <https://grafana.com/docs/grafana/latest/>`__.

An allocation's metrics, including its **Allocation lifecycle** chart, begin once it has run for
:ref:`observability.task_mapping_delay <master-config-observability>` (5 minutes by default),
counted from when its containers start, including image pulls. Allocations that end sooner have
no metrics, so their charts stay empty.

The master runs a fixed set of queries after checking access to the task. It does not expose a
general PromQL proxy. An optional allocation selector is checked against the task's allocations.
Queries are limited to seven days, 1,440 points per series, a minimum 15-second step, and a shared
10-second timeout. At most four resource requests run concurrently per master. The GPU health view
adds one XID query of its own, at most every 30 seconds per master, with a 5-second timeout.

Reading the Charts
==================

The **Resources** tab of a trial:

.. image:: /assets/images/task-resources.png
   :alt: The Resources tab of a trial with its CPU and memory charts over the run

|

Select a preset or a custom time range and optionally one allocation. The default range,
**Since start**, begins when the task's first allocation got its resources, so time spent queued
is not shown; with one allocation selected, it runs from that allocation's start to its end, or to
now while it runs. Each allocation's charts start empty for the mapping delay above. If no
allocation has got its resources, or the master cannot list the allocations within 10 seconds, it
begins when the task was submitted.
It shows at most the most recent 7 days. The other presets count back from now, or from the end of
an ended task. Running tasks refresh every 30 seconds while the page is visible.
Drag across a chart to zoom the shared timeline. Empty periods remain gaps rather than zeros.
If access is denied or the task is unavailable, the page clears the charts and stops refreshing.
Select **Retry** to check again. A temporary refresh failure leaves the last successful charts
visible with a warning.

Trials and shells record the GPUs each container sees when it starts, in the order of ``nvidia-smi``
inside the container. A GPU legend shows a GPU's position in that list (``GPU 0``, ``GPU 1``, ...)
only when the lists of the allocation's containers together name as many GPUs as the allocation has
slots, since a list can miss GPUs that ``nvidia-smi`` failed to report. Otherwise, and for commands,
generic tasks, and TensorBoards, which record no GPUs, the legend shows the start of the GPU UUID.
Hover over a legend entry for the GPU UUID, host, allocation, PCI bus ID, GPU index on the host, and
model.

GPU values describe the entire assigned device and may include other processes. Shared-device
ownership conflicts are omitted by the recording rules. Child tasks are not aggregated. An
all-zero RSS response produces a warning because some cAdvisor environments do not report RSS;
working set is a separate memory signal. Retention and historical ownership availability depend
on the existing Prometheus deployment; enabling the page does not reconstruct missing history.

REST API
========

MCP servers and agents can query the same metrics after submitting a task. The endpoints use
the existing Determined login token:

-  ``GET /api/v1/task-resources/capability`` reports whether the integration is enabled.
-  ``GET /api/v1/tasks/{task_id}/resources`` returns metrics for one task under the
   same permissions as the WebUI. Missing and unauthorized tasks both return HTTP 404.

Set ``DET_MASTER`` to the master origin, ``DET_TOKEN`` to a login token, and ``TASK_ID`` to the
submitted task's ID. Query the last hour with:

.. code:: bash

   END=$(date +%s)
   START=$((END - 3600))
   curl --get "$DET_MASTER/api/v1/tasks/$TASK_ID/resources" \
     -H "Authorization: Bearer $DET_TOKEN" \
     --data-urlencode "start=$START" \
     --data-urlencode "end=$END" \
     --data-urlencode "step=30"

``start`` and ``end`` are Unix seconds; ``step`` is seconds between samples. Add
``allocationId`` to select one allocation belonging to the task. The query limits described
above also apply to the API.

The response contains ``enabled``, ``series``, and ``warnings``. Each series identifies its
``metric`` and allocation, node, or GPU labels. Samples contain numeric ``timestampSeconds``
and an optional numeric ``value``. Treat a missing or null value as unavailable, not zero.
Automation should inspect warnings before making optimization decisions, especially for
whole-device GPU measurements and unverified RSS values.

The generated :ref:`REST API reference <rest-api>` documents the request and response types.
Deployed masters serve the same specification at ``/api/v1/api.swagger.json`` and the interactive
reference at ``/docs/rest-api/``. The existing WebUI endpoints remain available for compatibility.

The :ref:`Grafana link <grafana-task-resources>` remains available when task resource monitoring is
disabled and a Grafana dashboard is configured. When task resource monitoring is enabled, resource
links stay within Determined. Grafana continues to manage its own access permissions separately.
