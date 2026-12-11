.. _master-config-reference:

################################
 Master Configuration Reference
################################

The Determined master supports various configuration settings that can be set via a :ref:`YAML
configuration file <topic-guides_yaml>`, environment variables, or command-line options. The
configuration file is typically located at ``/etc/determined/master.yaml`` on the master and it is
read when the master starts up.

To inspect the configuration of an active master, use the Determined CLI and execute the command
``det master config``.

The master supports the following configuration settings:

*****************
 ``config_file``
*****************

Path to the master configuration file. Normally this should only be set via an environment variable
or command-line option. Defaults to ``/etc/determined/master.yaml``.

**********
 ``port``
**********

The TCP port on which the master accepts incoming connections. If TLS has been enabled, defaults to
``8443``; otherwise defaults to ``8080``.

.. _master-task-container-defaults:

*****************************
 ``task_container_defaults``
*****************************

Specifies defaults for all task containers. A task represents a single schedulable unit, such as a
trial, command, or TensorBoard.

``shm_size_bytes``
==================

The size (in bytes) of ``/dev/shm`` for Determined task containers. Defaults to ``4294967296``.

``network_mode``
================

The Docker network to use for the Determined task containers. If this is set to ``host``, `Docker
host-mode networking <https://docs.docker.com/engine/network/drivers/host/>`__ will be used instead.
Defaults to ``bridge``.

.. _master-config-reference-dtrain-network-interface:

``dtrain_network_interface``
============================

The network interface to use during distributed training. If not set, Determined automatically
determines the network interface to use.

When training a model with multiple machines, the host network interface used by each machine must
have the same interface name across machines. The network interface to use can be determined
automatically, but there may be issues if there is an interface name common to all machines but it
is not routable between machines. Determined already filters out common interfaces like ``lo`` and
``docker0``, but agent machines may have others. If interface detection is not finding the
appropriate interface, the ``dtrain_network_interface`` option can be used to set it explicitly
(e.g., ``eth11``).

.. include:: ../../_shared/note-dtrain-learn-more.txt

``cpu_pod_spec``
================

Defines the default pod spec which will be applied to all CPU-only tasks when running on Kubernetes.
See :ref:`custom-pod-specs` for details.

``gpu_pod_spec``
================

Defines the default pod spec which will be applied to all GPU tasks when running on Kubernetes. See
:ref:`custom-pod-specs` for details.

``image``
=========

Defines the default Docker image to use when executing the workload. If a Docker image is specified
in the :ref:`experiment config <exp-environment-image>` this default is overridden. This image must
be accessible via ``docker pull`` to every Determined agent machine in the cluster. Users can
configure different container images for NVIDIA GPU tasks using the ``cuda`` key (``gpu`` prior to
Determined 0.17.6), CPU tasks using ``cpu`` key, and ROCm (AMD GPU) tasks using the ``rocm`` key.
Default values:

-  ``determinedai/pytorch-ngc-dev:0736b6d`` for NVIDIA GPUs and for CPUs.
-  ``determinedai/environments:rocm-5.0-pytorch-1.10-tf-2.7-rocm-0.26.4`` for ROCm.

For TensorFlow users, we provide an image that must be referenced in the experiment configuration:

-  ``determinedai/tensorflow-ngc-dev:0736b6d`` for NVIDIA GPUs and for CPUs.

``environment_variables``
=========================

A list of environment variables that will be set in every task container. Each element of the list
should be a string of the form ``NAME=VALUE``. See :ref:`environment-variables` for more details.
Environment variables specified in the experiment configuration will override default values
specified here. You can customize environment variables for CUDA (NVIDIA GPU), CPU, and ROCm (AMD
GPU) tasks differently by specifying a dict with ``cuda`` (``gpu`` prior to Determined 0.17.6),
``cpu``, and ``rocm`` keys.

``startup_hook``
================

An optional inline script that will be executed as part of task set up. This is defined under
`task_container_defaults` at master or resource pool level. This script will be executed using
`/bin/bash`.

``log_policies``
================

A list of log policies that take effect when a trial reports a log that matches a pattern. For
details, visit :ref:`log_policies <config-log-policies>`.

``force_pull_image``
====================

Defines the default policy for forcibly pulling images from the Docker registry and bypassing the
Docker cache. If a pull policy is specified in the :ref:`experiment configuration
<exp-environment-image>` this default value is overridden. Please note that as of November 1st,
2020, unauthenticated users will be `capped at 100 pulls from Docker Hub per 6 hours
<https://www.docker.com/blog/scaling-docker-to-serve-millions-more-developers-network-egress/>`__.
Defaults to ``false``.

``registry_auth``
=================

Defines the default `Docker registry credentials
<https://docs.docker.com/reference/api/engine/version/v1.30/>`__ to use when pulling a custom base
Docker image, if needed. If credentials are specified in the :ref:`experiment config
<exp-environment-image>` this default value is overridden. Credentials are specified as the
following nested fields:

-  ``username`` (required)
-  ``password`` (required)
-  ``serveraddress`` (required)
-  ``email`` (optional)

``add_capabilities``
====================

The default list of Linux capabilities to grant to task containers. Ignored by resource managers of
type ``kubernetes``. See :ref:`environment.add_capabilities <exp-environment-add-capabilities>` for
more details.

``drop_capabilities``
=====================

Just like ``add_capabilities`` but for dropping capabilities.

``devices``
===========

The default list of devices to pass to the Docker daemon. Ignored by resource managers of type
``kubernetes``. See :ref:`resources.devices <exp-resources-devices>` for more details.

``bind_mounts``
===============

The default bind mounts to pass to the Docker container. Ignored by resource managers of type
``kubernetes``. See :ref:`bind_mounts <exp-bind-mounts>` for more details.

``kubernetes``
==============

``max_slots_per_pod`` See :ref:`resource_manager.max_slots
<master-config-reference-max-slots-per-pod>` for more details.

``slurm``
=========

Additional Slurm options when launching trials with ``sbatch``. See :ref:`environment.slurm
<slurm-config>` for more details.

``pbs``
=======

Additional PBS options when launching trials with ``qsub``. See :ref:`environment.pbs <pbs-config>`
for more details.

**********
 ``root``
**********

Specifies the root directory of the state files. Defaults to ``/usr/share/determined/master``.

***********
 ``cache``
***********

Configuration for file cache.

``cache_dir``
=============

Specifies the root directory for file cache. Defaults to ``/var/cache/determined``. Note that the
master would break on startup if it does not have access to create this default directory.

******************
 ``launch_error``
******************

Optional. Specifies whether to refuse an experiment or task if the slots requested exceeds the
cluster capacity. This option has no effect for Kubernetes or Slurm clusters. If ``false``, only a
warning is returned. The default value is ``true``.

******************
 ``cluster_name``
******************

Optional. Specify a human-readable name for this cluster.

**********************
 ``ui_customization``
**********************

Optional. Applies only to the Determined Enterprise Edition. This section contains options to
customize the UI.

``logo_paths``
==============

Specifies the paths to variations of the user-provided logo to be shown in the UI. Ensure these are
accessible and reachable by the master service. The logo file should be a valid image format, with
SVG recommended.

Logo is defined in four variations, all need to be provided.

-  ``dark_horizontal``: The logo to be shown in the dark theme in the horizontal layout.
-  ``dark_vertical``: The logo to be shown in the dark theme in the vertical layout.
-  ``light_horizontal``: The logo to be shown in the light theme in the horizontal layout.
-  ``light_vertical``: The logo to be shown in the light theme in the vertical layout.

.. _master-config-resource-manager:

**********************
 ``resource_manager``
**********************

The resource manager used to acquire resources. Defaults to ``agent``.

For Kubernetes installations, if you define additional resource managers, the resource manager
specified under the primary resource_manager key here is considered the default.

.. _master-config-rm-cluster-name:

``cluster_name``
================

Optional for single resource manager configurations. Required for multiple resource manager
(Multi-RM) configurations. Specifies the resource manager's associated cluster name. This references
the cluster on which a Determined deployment is running. Defaults to ``default`` if not specified.
For Kubernetes installations with additional resource managers, ensure unique names for all resource
managers in the cluster.

**NOTE:** ``resource_manager.cluster_name`` is separate from the ``cluster_name`` field of the
master config that provides a readable name for the Determined deployment.

``name``
--------

(deprecated) Specifies the resource manager's name. ``cluster_name`` should be specified instead.

``metadata``
============

Optional. Stores additional information about the resource manager in a yaml map, such as the zone,
region, or location.

For example:

.. code:: yaml

   metadata:
      region: us-west1
      zone: us-west1-a

``type: agent``
===============

The agent resource manager includes static and dynamic agents.

``scheduler``
-------------

Specifies how Determined schedules tasks to agents on resource pools. A resource pool with its own
:ref:`scheduler <master-config-pool-scheduler>` does not use this one at all: the pool's replaces it
entirely. For more on scheduling behavior in Determined, see :ref:`scheduling`.

``type``
^^^^^^^^

   The scheduling policy to use when allocating resources between different tasks (experiments,
   shells, etc.). Defaults to ``priority``.

   -  ``fair_share``: (deprecated) Tasks receive a proportional amount of the available resources
      depending on the resource they require and their weight.

   -  ``priority``: Tasks are scheduled based on their priority, which can range from the values 1
      to 99 inclusive. Lower priority numbers indicate higher-priority tasks. A lower-priority task
      will never be scheduled while a higher-priority task is pending. Zero-slot tasks (e.g.,
      CPU-only shells, TensorBoards) are prioritized separately from tasks requiring slots (e.g.,
      experiments running on GPUs). Task priority can be assigned using the ``resources.priority``
      field. If a task does not specify a priority it is assigned the ``default_priority``.

      -  ``preemption``: Specifies whether lower-priority tasks should be preempted to schedule
         higher priority tasks. Tasks are preempted in order of lowest priority first.
      -  ``default_priority``: The priority that is assigned to tasks that do not specify a
         priority. Can be configured to 1 to 99 inclusively. Defaults to ``42``.

``fitting_policy``
^^^^^^^^^^^^^^^^^^

   The scheduling policy to use when assigning tasks to agents in the cluster. Defaults to ``best``.

   -  ``best``: The best-fit policy ensures that tasks will be preferentially "packed" together on
      the smallest number of agents. Inside the agent, each task's GPUs are packed by NUMA node
      (:ref:`numa_packing <master-config-numa-packing>`).

   -  ``worst``: The worst-fit policy ensures that tasks will be placed on under-utilized agents.
      Inside the agent, a task takes free GPUs in no particular order, unless its
      ``prefer_gpu_topology`` chooses them.

.. _allow-uneven-slots:

``allow_heterogeneous_fits``
^^^^^^^^^^^^^^^^^^^^^^^^^^^^

   Fit distributed jobs onto agents of different sizes. When enabled, we still prefer to fit jobs on
   same sized nodes but will fallback to allow heterogeneous fits. Sizes should be powers of two for
   the fitting algorithm to work.

.. _master-config-numa-packing:

``numa_packing``
^^^^^^^^^^^^^^^^

   Whether ``fitting_policy: best`` chooses each task's GPUs inside the agent by NUMA node. Defaults
   to ``true``. ``false`` takes free GPUs in no particular order, as ``worst`` does, so GPUs in
   error are not used last. A task with :ref:`prefer_gpu_topology
   <exp-config-resources-prefer-gpu-topology>` ``"soft"`` still gets a ranked set when ``"soft"``
   ranks, with fewer GPUs in error first and ties to the lowest IDs; when it does not rank (an
   unknown topology, every pair of free GPUs unknown, more than 20000 sets), it also takes free GPUs
   in no particular order. A task with ``"strong"`` still gets the set of one NUMA node. It never
   changes how many slots a task gets, and it has no effect under ``worst``. It changes which agent
   a task gets only for ``"soft"``, which in a pool that packs prefers an agent where one NUMA node
   has the task's slots free; ``false`` turns that off too. Dynamic pool specs accept it as well.

   Packing applies to every task with 1 or more slots and reads the NUMA node that each agent
   reports for its GPUs (:ref:`GPU topology <agent-gpu-topology>`). Among the free GPUs, a task gets
   the set that ranks first by, in order:

   #. fewer GPUs in error: an NVML health call of the GPU failed at agent start, or the GPU has a
      :ref:`recent critical XID <agent-gpu-xids>`;
   #. fewer GPUs without a known NUMA node;
   #. fewer pairs of GPUs on different NUMA nodes;
   #. the free GPUs left on each NUMA node, largest first: the set that leaves more on the fullest
      node, so it takes from the node with the fewest free GPUs that can hold the task;
   #. for a set on one NUMA node, fewer allocatable slots on that node;
   #. the lowest GPU IDs.

   Rows 3 to 5 count only healthy GPUs with a known NUMA node, so a task that has to take GPUs in
   error gets the lowest IDs among them. Packing never reads the PCIe link width; only
   ``prefer_gpu_topology`` does: ``soft`` ranks a pair with a narrow GPU after the otherwise equal
   full pair, and ``strong`` prefers the NUMA node whose set has fewer narrow GPUs. On an agent with
   two NUMA nodes, a task that fits one node gets the lowest free IDs of the node with the fewest
   free GPUs; a task that fits neither takes every free GPU of the node with the most free GPUs,
   then the lowest free IDs of the other. For example, 1-slot tasks fill an idle 8-GPU agent with
   GPUs 0-3 on node 0 and 4-7 on node 1 in the order 0 to 7, and with free GPUs 0, 1, 4, 5 and 6 a
   3-slot task gets 4, 5 and 6. The GPUs are passed to the task in ascending order
   (``DET_SLOT_IDS``).

   An agent whose topology the master does not have, for example right after a master restart until
   the agent reconnects, gives the lowest free IDs, GPUs with a recent critical XID last. Slots
   without a NUMA node, such as CPU slots, are taken lowest IDs first too. A selection that fails,
   which the master logs as an error, takes free GPUs in no particular order; a task with
   ``prefer_gpu_topology: strong`` waits instead. A NUMA node equals a socket only with NPS1: with
   NPS2 or NPS4, packing can choose GPUs on two sockets while a set on one socket is free.

   A GPU that fails tasks without an NVML error or a critical XID still takes every task whose set
   includes it, restarts included. Leave it out with :ref:`exclude_gpus <agent-exclude-gpus>`: ``det
   slot disable`` lasts only until the agent reconnects, the agent is enabled or disabled, or the
   master restarts.

   An earlier master does not start while ``master.yaml`` or a dynamic pool spec sets this option,
   so remove it from both before rolling back. A pool spec without a ``scheduler`` stores a copy of
   the ``master.yaml`` scheduler, which a master before 0.41 reads: after removing the option from
   ``master.yaml``, start this master once before rolling back below 0.41.

``default_aux_resource_pool``
-----------------------------

The default resource pool to use for tasks that do not need dedicated compute resources, auxiliary,
or systems tasks. Defaults to ``default`` if no resource pool is specified.

``default_compute_resource_pool``
---------------------------------

The default resource pool to use for tasks that require compute resources, e.g. GPUs or dedicated
CPUs. Defaults to ``default`` if no resource pool is specified.

``require_authentication``
--------------------------

Whether to require that agent connections be verified using mutual TLS.

``client_ca``
-------------

Certificate authority file to use for verifying agent certificates.

``type: kubernetes``
====================

The ``kubernetes`` resource manager launches tasks on a Kubernetes cluster. The Determined master
must be running within the Kubernetes cluster. When using the ``kubernetes`` resource manager, we
recommend deploying Determined using the :ref:`Determined Helm Chart <install-on-kubernetes>`. When
installed via Helm, the configuration settings below will be set automatically. For more information
on using Determined with Kubernetes, see the :ref:`documentation <determined-on-kubernetes>`.

``namespace``
-------------

This field is no longer supported, use ``default_namespace`` instead.

.. _master-config-default-namespace:

``default_namespace``
---------------------

Optional. Specifies the default namespace where Determined will deploy namespaced resources if the
workspace is not bound to a specific namespace.

.. _master-config-reference-max-slots-per-pod:

``max_slots_per_pod``
---------------------

Each multi-slot (distributed training) task will be scheduled as a set of ``slots_per_task /
max_slots_per_pod`` separate pods, with each pod assigned up to ``max_slots_per_pod`` slots.
Distributed tasks with sizes that are not divisible by ``max_slots_per_pod`` are never scheduled. If
you have a cluster of different size nodes, set ``max_slots_per_pod`` to the greatest common divisor
of all the sizes. For example, if you have some nodes with 4 GPUs and other nodes with 8 GPUs, set
``maxSlotsPerPod`` to ``4`` so that all distributed experiments will launch with 4 GPUs per pod
(with two pods on 8-GPU nodes).

This field can also be set in ``task_container_defaults.kubernetes.max_slots_per_pod`` to allow per
resource pool ``max_slots_per_pod``.

``slot_type``
-------------

Resource type used for compute tasks. Valid options are ``gpu``, ``cuda``, ``cpu``, or ``rocm``.
Defaults to ``cuda``.

``slot_type: cuda``
^^^^^^^^^^^^^^^^^^^

   One NVIDIA GPU will be requested per compute slot. Prior to Determined 0.17.6, this option was
   called ``gpu``.

``slot_type: rocm``
^^^^^^^^^^^^^^^^^^^

   One AMD GPU will be requested per compute slot. The ``rocm`` slot type is an experimental
   feature.

``slot_type: cpu``
^^^^^^^^^^^^^^^^^^

   CPU resources will be requested for each compute slot. ``slot_resource_requests.cpu`` option is
   required to specify the specific amount of the resources.

``slot_resource_requests``
--------------------------

Supports customizing the resource requests made when scheduling Kubernetes pods.

``cpu``
^^^^^^^

   The number of Kubernetes CPUs to request per compute slot.

``master_service_name``
-----------------------

The service account Determined uses to interact with the Kubernetes API.

.. _cluster-configuration-slurm:

``type: slurm`` or ``pbs``
==========================

The HPC launcher submits tasks to a Slurm/PBS cluster. For more information, see :ref:`using_slurm`.

``master_host``
---------------

The hostname for the Determined master by which tasks will communicate with its API server.

``master_port``
---------------

The port for the Determined master.

``host``
--------

The hostname for the Launcher, which Determined communicates with to launch and monitor jobs.

``port``
--------

The port for the Launcher.

``protocol``
------------

The protocol for communicating with the Launcher.

``security``
------------

Security-related configuration settings for communicating with the Launcher.

``tls``
^^^^^^^

   TLS-related configuration settings.

   -  ``enabled``: Enable TLS.

   -  ``skip_verify``: Skip server certificate verification.

   -  ``certificate``: Path to a file containing the cluster's TLS certificate. Only needed if the
      certificate is not signed by a well-known CA; cannot be specified if ``skip_verify`` is
      enabled.

``container_run_type``
----------------------

The type of the container runtime to be used when launching tasks. The value may be ``apptainer``,
``singularity``, ``enroot``, or ``podman``. The default value is ``singularity``. The value
``singularity`` is also used when using Apptainer.

``auth_file``
-------------

The location of a file that contains an authorization token to communicate with the launcher. It is
automatically updated by the launcher as needed when the launcher is started. The specified path
must be writable by the launcher, and readable by the Determined master.

``slot_type``
-------------

The default slot type assumed when users request resources from Determined in terms of ``slots``.
Available values are ``cuda``, ``rocm``, and ``cpu``, where 1 ``cuda`` or ``rocm`` slot is 1 GPU.
Otherwise, CPU slots are requested. The number of CPUs allocated per node is 1, unless overridden by
``slots_per_node`` in the experiment configuration. Defaults per-partition to ``cuda`` if GPU
resources are found within the partition, else ``cpu``. If GPUs cannot be detected automatically,
for example when operating with ``gres_supported: false``, then this result may be overridden using
``partition_overrides``.

``slot_type: cuda``
^^^^^^^^^^^^^^^^^^^

   One NVIDIA GPU will be requested per compute slot. Partitions will be represented as a resource
   pool with slot type ``cuda`` which can be overridden using ``partition_overrides``.

``slot_type: rocm``
^^^^^^^^^^^^^^^^^^^

   One AMD GPU will be requested per compute slot. Partitions will be represented as a resource pool
   with slot type ``rocm`` which can be overridden using ``partition_overrides``.

``slot_type: cpu``
^^^^^^^^^^^^^^^^^^

   CPU resources will be requested for each compute slot. Partitions will be represented as a
   resource pool with slot type ``cpu``. One node will be allocated per slot.

``rendezvous_network_interface``
--------------------------------

The interface used to bootstrap communication between distributed jobs. For example, when using
horovod the IP address for the host on this interface is passed in the host list to ``horovodrun``.
Defaults to any interface beginning with ``eth`` if one exists, otherwise the IPv4 resolution of the
hostname.

``proxy_network_interface``
---------------------------

The interface used to proxy the master for services running on compute nodes. The interface Defaults
to the IPv4 resolution of the hostname.

``user_name``
-------------

The username that the Launcher will run as. It is recommended to set this to something other than
``root``. The user must have a home directory with read permissions for all users to enable access
to generated ``sbatch`` scripts and job log files. It must have access to the Slurm/PBS queue and
node status commands (``squeue``, ``sinfo``, ``pbsnodes``, ``qstat`` ) to discover partitions and to
display cluster usage.

When changing this value, ownership of the ``job_storage_root`` directory tree must be updated
accordingly, and the ``determined-master`` service must be restarted. See ``job_storage_root`` for
an example command to update the directory tree ownership.

``group_name``
--------------

The group that the Launcher will belong to. It should be a group that is not shared with other
non-privileged users.

``sudo_authorized``
-------------------

A comma-separated list of user/group specifications identifying users for which the launcher can
submit/control Slurm/PBS jobs using ``sudo``. This value will be added to the ``sudo`` configuration
created by the launcher. The default is ``ALL``. The specification ``!root`` is automatically
appended to this list to prevent privilege elevation. See the ``sudoers(5)`` definition of
``Runas_List`` for the full syntax of this value. See :ref:`sudo_configuration` for details.

``apptainer_image_root`` or ``singularity_image_root``
------------------------------------------------------

The shared directory where Apptainer/Singularity images should be located. Only one of these two can
be specified. This directory must be visible to the launcher and from the compute nodes. See
:ref:`slurm-image-config` for more details.

``job_storage_root``
--------------------

The shared directory where temporary job-related files will be stored for each active HPC job. It
hosts the necessary Determined executables for the job, any model and configuration files, space for
per-rank ``/tmp`` and working directories, generated Slurm/PBS scripts, and any log files. This
directory must be writable by the launcher and the compute nodes. It must be owned by the configured
``user_name`` and readable by all users that may launch jobs. If ``user_name`` is configured as
``root``, a directory must be specified, otherwise, the default is ``$HOME/.launcher``.

The content for an HPC job under this directory is normally removed automatically when the job
terminates. Content may be manually purged when there are no active HPC jobs. If ``user_name`` is
changed, you can adjust the ownership of this directory using the command of the form:

.. code::

   chown -R --from={prior_user_name} {user_name}:{group_name} {job_storage_root}

``path``
--------

The ``PATH`` for the launcher service so that it is able to find the Slurm, PBS, Singularity, NVIDIA
binaries, etc., in case they are not in a standard location on the compute node. For example,
``PATH=/opt/singularity/3.8.5/bin:${PATH}``.

``ld_library_path``
-------------------

The ``LD_LIBRARY_PATH`` for the launcher service so that it is able to find the Slurm, PBS,
Singularity, NVIDIA libraries, etc., in case they are not in a standard location on the compute
node. For example,
``LD_LIBRARY_PATH=/cm/shared/apps/slurm/21.08.6/lib:/cm/shared/apps/slurm/21.08.6/lib/slurm:${LD_LIBRARY_PATH}``.

``launcher_jvm_args``
---------------------

Provides an override of the default HPC launcher JVM heap configuration.

``tres_supported``
------------------

Indicates if ``SelectType=select/cons_tres`` is set in the Slurm configuration. Affects how
Determined requests GPUs from Slurm. The default is true.

``gres_supported``
------------------

Indicates if GPU resources are properly configured in the HPC workload manager.

For PBS, the ``ngpus`` option can be used to identify the number of GPUs available on a node.

For Slurm, ``GresTypes=gpu`` is set in the Slurm configuration, and nodes with GPUs have properly
configured GRES to indicate the presence of any GPUs. The default is true. When false, Determined
will request ``slots_per_trial`` nodes and utilize only GPU 0 on each node. It is the user's
responsibility to ensure that GPUs will be available on nodes selected for the job using other
configurations, such as targeting a specific resource pool with only GPU nodes or specifying a Slurm
constraint in the experiment configuration.

``partition_overrides``
-----------------------

A map of partition/queue names to partition-level overrides. For each configuration, if it is set
for a given partition, it overrides the setting at the root level and applies to the resource pool
resulting from this partition. Partition names are treated as case-insensitive.

``description``
^^^^^^^^^^^^^^^

   Description of the resource pool

``rendezvous_network_interface``
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

   Interface used to bootstrap communication between distributed jobs

``proxy_network_interface``
^^^^^^^^^^^^^^^^^^^^^^^^^^^

   Interface used to proxy the master for services running on compute nodes

``slot_type``
^^^^^^^^^^^^^

   The resource type used for tasks

``task_container_defaults``
^^^^^^^^^^^^^^^^^^^^^^^^^^^

   See :ref:`top-level setting <master-task-container-defaults>`.

   Each ``partition_overrides`` entry may specify a ``task_container_defaults`` that applies
   additional defaults on top of the :ref:`top-level task_container_defaults
   <master-task-container-defaults>` for all tasks launched on that partition. When applying the
   defaults, individual fields override prior values, and list fields are appended. If the partition
   is referenced in a custom HPC resource pool, an additional ``task_container_defaults`` may be
   applied by the resource pool.

   .. code::

      partition_overrides:
         mlde_cuda:
            description: Partition for CUDA jobs (tesla cards only)
            slot_type: cuda
            task_container_defaults:
               dtrain_network_interface: hsn0,hsn1,hsn2,hsn3
               slurm:
                  sbatch_args:
                     - --cpus-per-gpu=16
                     - --mem-per-gpu=65536
                  gpu_type: tesla
         mlde_cpu:
            description: Generic CPU job partition (limited to node001)
            slot_type: cpu
            task_container_defaults:
               slurm:
                  sbatch_args:
                        --nodelist=node001

``default_aux_resource_pool``
-----------------------------

The default resource pool to use for tasks that do not need dedicated compute resources, auxiliary,
or systems tasks. Defaults to the Slurm/PBS default partition if no resource pool is specified.

``default_compute_resource_pool``
---------------------------------

The default resource pool to use for tasks that require compute resources, e.g. GPUs or dedicated
CPUs. Defaults to the Slurm/PBS default partition if it has GPU resources and if no resource pool is
specified.

``job_project_source``
----------------------

Configures labeling of jobs on the HPC cluster (via Slurm ``--wckey`` or PBS ``-P``). Allowed values
are:

``project``
^^^^^^^^^^^

   Use the project name of the experiment (this is the default, if no project nothing is passed to
   workload manager).

``workspace``
^^^^^^^^^^^^^

   Use the workspace name of the project (if no workspace, nothing is passed to workload manager).

``label`` [:``prefix``]
^^^^^^^^^^^^^^^^^^^^^^^

   Use the value from the experiment configuration tags list (if no matching tags, nothing is passed
   to workload manager).

   If a tag in the list begins with the specified ``prefix``, remove the prefix and use the
   remainder as the value for the WCKey/Project. If multiple tag values begin with ``prefix``, the
   remainders are concatenated with a comma (,) separator for Slurm or underscore (_) for PBS.

   If a ``prefix`` is not specified or empty, all tags will be matched (and therefore concatenated).

   Workload managers do not generally support multiple WCKey/Project values so it is recommended
   that ``prefix`` is configured to match a single label to enable use of the workload manager
   reporting tools that summarize usage by each WCKey/Project value.

.. _cluster-resource-pools:

********************
 ``resource_pools``
********************

A list of resource pools. A resource pool is a collection of identical computational resources. You
can specify which resource pool a job should be assigned to when the job is submitted. Refer to the
documentation on :ref:`resource-pools` for more information. Defaults to a resource pool with a name
``default``.

``pool_name``
=============

Specifies the name of the resource pool, which must be unique among all defined resource pools.

``description``
===============

The description of the resource pool.

``max_aux_containers_per_agent``
================================

The maximum number of auxiliary or system containers that can be scheduled on each agent in this
pool.

``agent_reconnect_wait``
========================

Maximum time the master should wait for a disconnected agent before considering it dead. Defaults
to 150 seconds, matching the default agent reconnection window. During this period the disconnected
agent cannot accept new work, but its slots and running containers are retained for recovery. Longer
values tolerate longer connection failures at the cost of delaying failed-agent cleanup and making
the unavailable capacity visible for longer.

An agent that an administrator disabled (``det agent disable``, with or without ``--drain``) stays
disabled, and draining if it was, when it reconnects within this period, when it registers again
after it, for example after a host reboot, and after a master restart. Only ``det agent enable``
enables it. The master keeps the disable by agent ID: an agent that does not come back keeps it, and
an agent that registers later with the same ID starts disabled. Enabling an agent that is not
connected deletes its disable, so that it registers enabled.

``agent_reattach_enabled`` (deprecated)
========================================

Deprecated and ignored since 0.21.0: agent reattachment is always enabled. Recovery still depends
on the agent reconnecting within the pool's ``agent_reconnect_wait`` period and the agent's own
reconnect attempt/backoff settings. Setting this flag does not extend either recovery window.

``task_container_defaults``
===========================

Each resource pool may specify a ``task_container_defaults`` that applies additional defaults on top
of the :ref:`top-level setting <master-task-container-defaults>` (and ``partition_overrides`` for
Slurm/PBS) for all tasks launched in that resource pool. When applying the defaults, individual
fields override prior values, and list fields are appended.

``kubernetes_namespace``
========================

When the Kubernetes resource manager is in use, this specifies a `namespace
<https://kubernetes.io/docs/concepts/overview/working-with-objects/namespaces/>`__ that tasks in
this resource pool will be launched into.

.. _master-config-pool-scheduler:

``scheduler``
=============

Specifies how Determined schedules tasks to agents. For more on scheduling behavior in Determined,
see :ref:`scheduling`.

A pool without ``scheduler`` uses the global one. A pool's ``scheduler`` replaces the global one
entirely: every field it leaves out takes its default, not the global value. A pool that sets only
``numa_packing: false`` gets ``type: priority`` with ``default_priority: 42``, no preemption and
``fitting_policy: best``, whatever the global scheduler sets. So repeat the global fields that the
pool keeps:

.. code:: yaml

   resource_pools:
     - pool_name: default
       scheduler:
         type: priority
         fitting_policy: best
         numa_packing: false

``type``
--------

The scheduling policy to use when allocating resources between different tasks (experiments, shells,
etc.). Defaults to ``priority``.

``fair_share``
^^^^^^^^^^^^^^

   (deprecated) Tasks receive a proportional amount of the available resources depending on the
   resource they require and their weight.

``priority``
^^^^^^^^^^^^

   Tasks are scheduled based on their priority, which can range from the values 1 to 99 inclusive.
   Lower priority numbers indicate higher-priority tasks. A lower-priority task will never be
   scheduled while a higher-priority task is pending. Zero-slot tasks (e.g., CPU-only shells,
   TensorBoards) are prioritized separately from tasks requiring slots (e.g., experiments running on
   GPUs). Task priority can be assigned using the ``resources.priority`` field. If a task does not
   specify a priority it is assigned the ``default_priority``.

   -  ``preemption``: Specifies whether lower-priority tasks should be preempted to schedule higher
      priority tasks. Tasks are preempted in order of lowest priority first.
   -  ``default_priority``: The priority that is assigned to tasks that do not specify a priority.
      Can be configured to 1 to 99 inclusively. Defaults to ``42``.

``fitting_policy``
------------------

The scheduling policy to use when assigning tasks to agents in the cluster. Defaults to ``best``.

``best``
^^^^^^^^

   The best-fit policy ensures that tasks will be preferentially "packed" together on the smallest
   number of agents.

``worst``
^^^^^^^^^

   The worst-fit policy ensures that tasks will be placed on under-utilized agents.

``numa_packing``
----------------

Whether ``fitting_policy: best`` chooses each task's GPUs inside the agent by NUMA node. Defaults to
``true``, also when the global scheduler sets ``false``: a pool's ``scheduler`` that leaves it out
packs (see ``scheduler`` above). See :ref:`numa_packing <master-config-numa-packing>`.

``provider``
============

Specifies the configuration of dynamic agents.

``master_url``
--------------

The full URL of the master. A valid URL is in the format of ``scheme://host:port``. The scheme must
be either ``http`` or ``https``. If the master is deployed on EC2, rather than hardcoding the IP
address, you should use one of the following to set the host as an alias: ``local-ipv4``,
``public-ipv4``, ``local-hostname``, or ``public-hostname``. If the master is deployed on GCP,
rather than hardcoding the IP address, you should use one of the following to set the host as an
alias: ``internal-ip`` or ``external-ip``. Which one you should select is based on your network
configuration. On master startup, we will replace the above alias host with its real value. Defaults
to ``http`` as scheme, local IP address as host, and ``8080`` as port.

``master_cert_name``
--------------------

A hostname for which the master's TLS certificate is valid, if the host specified by the
``master_url`` option is an IP address or is not contained in the certificate. See :ref:`tls` for
more information.

``startup_script``
------------------

One or more shell commands that will be run during agent instance start up. These commands are
executed as root as soon as the agent cloud instance has started and before the Determined agent
container on the instance is launched. For example, this feature can be used to mount a distributed
file system or make changes to the agent instance's configuration. The default value is the empty
string. It may be helpful to use the YAML ``|`` syntax to specify a multi-line string. For example,

.. code::

   startup_script: |
                   mkdir -p /mnt/disks/second
                   mount /dev/sdb1 /mnt/disks/second

``container_startup_script``
----------------------------

One or more shell commands that will be run when the Determined agent container is started. These
commands are executed inside the agent container but before the Determined agent itself is launched.
For example, this feature can be used to configure Docker so that the agent can pull task images
from GCR securely (see :ref:`this example <gcp-pull-gcr>` for more details). The default value is
the empty string.

``agent_docker_image``
----------------------

The Docker image to use for the Determined agents. A valid form is ``<repository>:<tag>``. Defaults
to ``determinedai/determined-agent:<master version>``.

``agent_docker_network``
------------------------

The Docker network to use for the Determined agent and task containers. If this is set to ``host``,
`Docker host-mode networking <https://docs.docker.com/engine/network/drivers/host/>`__ will be used
instead. The default value is ``determined``.

``agent_docker_runtime``
------------------------

The Docker runtime to use for the Determined agent and task containers. Defaults to ``runc``.

``max_idle_agent_period``
-------------------------

How long to wait before terminating idle dynamic agents. This string is a sequence of decimal
numbers, each with optional fraction and a unit suffix, such as "30s", "1h", or "1m30s". Valid time
units are "s", "m", "h". The default value is ``20m``.

``max_agent_starting_period``
-----------------------------

How long to wait for agents to start up before retrying. This string is a sequence of decimal
numbers, each with optional fraction and a unit suffix, such as "30s", "1h", or "1m30s". Valid time
units are "s", "m", "h". The default value is ``20m``.

``min_instances``
-----------------

Min number of Determined agent instances. Defaults to ``0``.

``max_instances``
-----------------

Max number of Determined agent instances. Defaults to ``5``.

``launch_error_timeout``
------------------------

Duration for which a provisioning error is valid. Tasks that are unschedulable in the existing
cluster may be canceled. After the timeout period, the error state is reset. Defaults to ``0s``.

``launch_error_retries``
------------------------

Number of retries to allow before registering a provider provisioning error with
``launch_error_timeout`` duration. Defaults to ``0``.

``type: aws``
-------------

Required. Specifies running dynamic agents on AWS.

``region``
^^^^^^^^^^

   The region of the AWS resources used by Determined. We advise setting this region to be the same
   region as the Determined master for better network performance. Defaults to the same region as
   the master.

``root_volume_size``
^^^^^^^^^^^^^^^^^^^^

   Size of the root volume of the Determined agent in GB. We recommend at least 100GB. Defaults to
   ``200``.

``image_id``
^^^^^^^^^^^^

   Optional. The AMI ID of the Determined agent. Defaults to the latest AWS agent image.

``tag_key``
^^^^^^^^^^^

   Key for tagging the Determined agent instances. Defaults to ``managed-by``.

``tag_value``
^^^^^^^^^^^^^

   Value for tagging the Determined agent instances. Defaults to the master instance ID if the
   master is on EC2, otherwise ``determined-ai-determined``.

``custom_tags``
^^^^^^^^^^^^^^^

   List of arbitrary user-defined tags that are added to the Determined agent instances and do not
   affect how Determined works. Each tag must specify ``key`` and ``value`` fields. Defaults to the
   empty list.

   -  ``key``: Key of custom tag.
   -  ``value``: value of custom tag.

``instance_name``
^^^^^^^^^^^^^^^^^

   Name to set for the Determined agent instances. Defaults to ``determined-ai-agent``.

``ssh_key_name``
^^^^^^^^^^^^^^^^

   Required. The name of the SSH key registered with AWS for SSH key access to the agent instances.

``iam_instance_profile_arn``
^^^^^^^^^^^^^^^^^^^^^^^^^^^^

   The Amazon Resource Name (ARN) of the IAM instance profile to attach to the agent instances.

``network_interface``
^^^^^^^^^^^^^^^^^^^^^

   Network interface to set for the Determined agent instances.

   -  ``public_ip``: Whether to use public IP addresses for the Determined agents. See
      :ref:`aws-network-requirements` for instructions on whether a public IP should be used.
      Defaults to ``true``.

   -  ``security_group_id``: The ID of the security group that will be used to run the Determined
      agents. This should be the security group you identified or created in
      :ref:`aws-network-requirements`. Defaults to the default security group of the specified VPC.

   -  ``subnet_id``: The ID of the subnet to run the Determined agents in. Defaults to the default
      subnet of the default VPC.

``instance_type``
^^^^^^^^^^^^^^^^^

   AWS instance type to use for dynamic agents. If ``instance_slots`` is not specified, for GPU
   instances this must be one of the following: ``g4dn.xlarge``, ``g4dn.2xlarge``, ``g4dn.4xlarge``,
   ``g4dn.8xlarge``, ``g4dn.16xlarge``, ``g4dn.12xlarge``, ``g4dn.metal``, ``g5.xlarge``,
   ``g5.2xlarge``, ``g5.4xlarge``, ``g5.8xlarge``, ``g5.12xlarge``, ``g5.16xlarge``,
   ``g5.24xlarge``, ``g5.48large``, ``p3.2xlarge``, ``p3.8xlarge``, ``p3.16xlarge``,
   ``p3dn.24xlarge``, or ``p4d.24xlarge``. For CPU instances, most general purpose instance types
   are allowed (``t2``, ``t3``, ``c4``, ``c5``, ``m4``, ``m5`` and variants). Defaults to
   ``g4dn.metal``.

``instance_slots``
^^^^^^^^^^^^^^^^^^

   The optional number of GPUs for the AWS instance type. This is used in conjunction with the
   ``instance_type`` in order to specify types that are not listed in the ``instance_type`` list
   above. Note that some GPUs may not be supported. **WARNING**: *be sure to specify the correct
   number of GPUs to ensure that provisioner launches the correct number of instances.*

``cpu_slots_allowed``
^^^^^^^^^^^^^^^^^^^^^

   Whether to allow slots on the CPU instance types. When ``true``, and if the instance type doesn't
   have any GPUs, each instance will provide a single CPU-based compute slot; if it has any GPUs,
   they'll be used for compute slots instead. Defaults to ``false``.

``spot``
^^^^^^^^

   Whether to use spot instances. Defaults to ``false``. See :ref:`aws-spot` for more details.

``spot_max_price``
^^^^^^^^^^^^^^^^^^

   Optional. Indicates the maximum price per hour that you are willing to pay for a spot instance.
   The market price for a spot instance varies based on supply and demand. If the market price
   exceeds the ``spot_max_price``, Determined will not launch instances. This field must be a string
   and must not include a currency sign. For example, $2.50 should be represented as ``"2.50"``.
   Defaults to the on-demand price for the given instance type.

``type: gcp``
-------------

Required. Specifies running dynamic agents on GCP.

``base_config``
^^^^^^^^^^^^^^^

   Instance resource base configuration that will be merged with the fields below to construct GCP
   inserting instance request. See `REST Resource: instances
   <https://cloud.google.com/compute/docs/reference/rest/v1/instances/insert>`__ for details.

``project``
^^^^^^^^^^^

   The project ID of the GCP resources used by Determined. Defaults to the project of the master.

``zone``
^^^^^^^^

   The zone of the GCP resources used by Determined. Defaults to the zone of the master.

``boot_disk_size``
^^^^^^^^^^^^^^^^^^

   Size of the root volume of the Determined agent in GB. We recommend at least 100GB. Defaults to
   ``200``.

``boot_disk_source_image``
^^^^^^^^^^^^^^^^^^^^^^^^^^

   Optional. The boot disk source image of the Determined agent that was shared with you. To use a
   specific version of the Determined agent image from a specific project, it should be set in the
   format: ``projects/<project-id>/global/images/<image-id>``. Defaults to the latest GCP agent
   image.

``label_key``
^^^^^^^^^^^^^

   Key for labeling the Determined agent instances. Defaults to ``managed-by``.

``label_value``
^^^^^^^^^^^^^^^

   Value for labeling the Determined agent instances. Defaults to the master instance name if the
   master is on GCP, otherwise ``determined-ai-determined``.

``name_prefix``
^^^^^^^^^^^^^^^

   Name prefix to set for the Determined agent instances. The names of the Determined agent
   instances are a concatenation of the name prefix and a pet name. Defaults to the master instance
   name if the master is on GCP otherwise ``determined-ai-determined``.

``network_interface``
^^^^^^^^^^^^^^^^^^^^^

   Required. Network configuration for the Determined agent instances. See the :ref:`gcp-api-access`
   section for the suggested configuration.

   -  ``network``: Required. Network resource for the Determined agent instances. The network
      configuration should specify the project ID of the network. It should be set in the format:
      ``projects/<project>/global/networks/<network>``.

   -  ``subnetwork``: Required. Subnetwork resource for the Determined agent instances. The subnet
      configuration should specify the project ID and the region of the subnetwork. It should be set
      in the format: ``projects/<project>/regions/<region>/subnetworks/<subnetwork>``.

   -  ``external_ip``: Whether to use external IP addresses for the Determined agent instances. See
      :ref:`gcp-network-requirements` for instructions on whether an external IP should be set.
      Defaults to ``false``.

``network_tags``
^^^^^^^^^^^^^^^^

   An array of network tags to set firewalls for the Determined agent instances. This is the one you
   identified or created in :ref:`firewall-rules`. Defaults to be an empty array.

``service_account``
^^^^^^^^^^^^^^^^^^^

   Service account for the Determined agent instances. See the :ref:`gcp-api-access` section for
   suggested configuration.

   -  ``email``: Email of the service account for the Determined agent instances. Defaults to the
      empty string.

   -  ``scopes``: List of scopes authorized for the Determined agent instances. As suggested in
      :ref:`gcp-api-access`, we recommend you set the scopes to
      ``["https://www.googleapis.com/auth/cloud-platform"]``. Defaults to
      ``["https://www.googleapis.com/auth/cloud-platform"]``.

``instance_type``
^^^^^^^^^^^^^^^^^

   Type of instance for the Determined agents.

   -  ``machine_type``: Type of machine for the Determined agents. Defaults to ``n1-standard-32``.
   -  ``gpu_type``: Type of GPU for the Determined agents. Set it to be an empty string to not use
      any GPUs. Defaults to ``nvidia-tesla-t4``.
   -  ``gpu_num``: Number of GPUs for the Determined agents. Defaults to 4.
   -  ``preemptible``: Whether to use preemptible dynamic agent instances. Defaults to ``false``.

``cpu_slots_allowed``
^^^^^^^^^^^^^^^^^^^^^

   Whether to allow slots on the CPU instance types. When ``true``, and if the instance type doesn't
   have any GPUs, each instance will provide a single CPU-based compute slot; if it has any GPUs,
   they'll be used for compute slots instead. Defaults to ``false``.

``operation_timeout_period``
^^^^^^^^^^^^^^^^^^^^^^^^^^^^

   Default value is ``5m``.

   The amount of time that a GCP operation can be tracked before timing out. The timeout period is
   specified using a string that consists of a sequence of decimal numbers, each with optional
   fraction, followed by a unit suffix. Valid time units are "s" for seconds, "m" for minutes, and
   "h" for hours.

   For example, you could set the timeout period to 30 seconds by using "30s", or to 1 minute and 30
   seconds by using "1m30s".

``type: hpc``
-------------

Required. Specifies a custom resource pool that submits work to an underlying Slurm/PBS partition on
an HPC cluster.

One resource pool is automatically created for each Slurm partition or PBS queue on an HPC cluster.
This provider enables the creation of additional resource pools with different submission options to
those partitions/queues.

``partition``
^^^^^^^^^^^^^

   The target HPC partition where jobs will be launched when using this resource pool. Add
   ``task_container_defaults`` to provide a resource pool with additional default options. The
   ``task_container_defaults`` from the resource pool are applied after any
   ``task_container_defaults`` from ``partition_overrides``. When applying the defaults, individual
   fields override prior values, and list fields are appended. This can be used to create a resource
   pool with homogeneous resources when the underlying partition or queue does not. Consider the
   following:

   .. code::

      resource_pools:
      - pool_name: defq_GPU_tesla
         description: Lands jobs on defq_GPU with tesla GPU selected, XL675d systems
         task_container_defaults:
            slurm:
            gpu_type: tesla
            sbatch_options:
               - -CXL675d
         provider:
            type: hpc
            partition: defq_GPU

   In this example, jobs submitted to the resource pool named ``defq_GPU_tesla`` will be executed in
   the HPC partition named ``defq_GPU`` with the ``gpu_type`` property set, and Slurm constraint
   associated with the feature ``XL675d`` used to identify the model type of the compute node.

.. _master-config-additional-resource-managers:

**********************************
 ``additional_resource_managers``
**********************************

Cluster administrators for Kubernetes installations can define additional resource managers for
connecting the Determined master service with remote clusters. Workloads that require proxying, such
as shells and TensorBoards, are not supported on remote clusters.

To define a single resource manager or designate the default resource manager, do not define it
under ``additional_resource_manager``; instead, use the primary ``resource_manager`` key.

Resource managers' cluster names (``resource_manager.cluster_name``) must be unique among all
defined resource managers.

Any additional resource managers must have at least one resource pool assigned to them. These
resource pool names must be defined and must be distinct among all resource pools across all
resource managers. You define resource pools for any additional resource managers within their
respective elements in the resource manager list (not at the root level).

For example, to define three resource managers (one default, two additional):

.. code:: yaml

   resource_manager: # the default resource manager
   resource_pool: # resource pools for the resource manager defined above.
      pool_name: "foo"

   additional_resource_managers:

      -  resource_manager:

      type: kubernetes # required, this feature is only for Kubernetes.
      name: "bar" # required
      resource_pools:
         pool_name: "abc"

      -  resource_manager:

      type: kubernetes # required, this feature is only for Kubernetes.
      name: "baz" # required
      resource_pools:
         pool_name: "def"

``resource_manager``
====================

Optional. Defines 'n'-many (multiple) resource managers under the ``additional_resource_manager``
key, following the existing resource manager configuration pattern. Each additional resource manager
requires a name and a nested ``resource_pools`` section.

************************
 ``checkpoint_storage``
************************

Specifies where model checkpoints will be stored. This can be overridden on a per-experiment basis
in the :ref:`experiment-configuration`. A checkpoint contains the architecture and weights of the
model being trained. Determined currently supports several kinds of checkpoint storage, ``gcs``,
``s3``, ``azure``, ``shared_fs``, and ``directory``, identified by the ``type`` subfield.

``type: gcs``
=============

Checkpoints are stored on Google Cloud Storage (GCS). Authentication is done using GCP's
"`Application Default Credentials
<https://googleapis.dev/python/google-api-core/latest/auth.html>`__" approach. When using Determined
inside Google Compute Engine (GCE), the simplest approach is to ensure that the VMs used by
Determined are running in a service account that has the "Storage Object Admin" role on the GCS
bucket being used for checkpoints. As an alternative (or when running outside of GCE), you can add
the appropriate `service account credentials
<https://cloud.google.com/docs/authentication/set-up-adc-attached-service-account>`__ to your
container (e.g., via a bind-mount), and then set the ``GOOGLE_APPLICATION_CREDENTIALS`` environment
variable to the container path where the credentials are located. See :ref:`environment-variables`
for more information on how to set environment variables in trial environments.

``bucket``
----------

The GCS bucket name to use.

``prefix``
----------

The optional path prefix to use. Must not contain ``..``. Note: Prefix is normalized, e.g.,
``/pre/.//fix`` -> ``/pre/fix``

``type: s3``
============

Checkpoints are stored in Amazon S3.

``bucket``
----------

The S3 bucket name to use.

``access_key``
--------------

The AWS access key to use.

``secret_key``
--------------

The AWS secret key to use.

``prefix``
----------

The optional path prefix to use. Must not contain ``..``. Note: Prefix is normalized, e.g.,
``/pre/.//fix`` -> ``/pre/fix``

``endpoint_url``
----------------

The optional endpoint to use for S3 clones, e.g., ``http://127.0.0.1:8080/``.

``type: azure``
===============

Checkpoints are stored in Microsoft's Azure Blob Storage. Authentication is performed by providing
either a connection string or an account URL and an optional credential.

``container``
-------------

The Azure Blob Storage container name to use.

``connection_string``
---------------------

The connection string for the service account to use.

``account_url``
---------------

The account URL for the service account to use.

``credential``
--------------

The optional credential to use in conjunction with the account URL.

.. note::

   Please only specify either ``connection_string`` or the ``account_url`` and ``credential`` pair.

``type: shared_fs``
===================

Checkpoints are written to a directory on the agent's file system. The assumption is that the system
administrator has arranged for the same directory to be mounted at every agent host, and for the
content of this directory to be the same on all agent hosts (e.g., by using a distributed or network
file system such as GlusterFS or NFS).

``host_path``
-------------

The file system path on each agent to use. This directory will be mounted to
``/determined_shared_fs`` inside the trial container.

``storage_path``
----------------

The optional path where checkpoints will be written to and read from. Must be a subdirectory of the
``host_path`` or an absolute path containing the ``host_path``. If unset, checkpoints are written to
and read from the ``host_path``.

``propagation``
---------------

(Advanced users only) Optional `propagation behavior
<https://docs.docker.com/engine/storage/bind-mounts/#configure-bind-propagation>`__ for replicas of
the bind-mount. Defaults to ``rprivate``.

When an experiment finishes, the system will optionally delete some checkpoints to reclaim space.
The ``save_experiment_best``, ``save_trial_best`` and ``save_trial_latest`` parameters specify which
checkpoints to save. See :ref:`checkpoint-garbage-collection` for more details.

``type: directory``
===================

Checkpoints are written to a local directory. For tasks running on Determined platform, it's a path
within the container. For detached mode, it's simply a local path.

The assumption is that a persistent storage will be mounted at the path parametrized by
``container_path`` option using ``bind_mounts``, ``pod_spec``, or other mechanisms. Otherwise, this
path will usually end up being ephemeral storage within the container, and the data will be lost
when the container exits.

.. warning::

   A TensorBoard does not inherit ``bind_mounts`` or ``pod_spec`` from its experiments. For an
   experiment with ``type: directory`` storage on a mount, give the TensorBoard the same mount, for
   example with ``det tensorboard start <experiment_id> --config-file <CONFIG FILE>``.

.. warning::

   When downloading checkpoints (e.g., using ``det checkpoint download``), Determined assumes the
   same directory is present locally at the same ``container_path``.

``container_path``
------------------

Required. The file system path to use.

********
 ``db``
********

Specifies the configuration of the database.

``user``
========

Required. The database user to use when logging into the database.

``password``
============

Required. The password to use when logging into the database.

``host``
========

Required. The database host to use.

``port``
========

Required. The database port to use.

``name``
========

Required. The database name to use.

``ssl_mode``
============

The SSL mode to use. See the `PostgreSQL documentation
<https://www.postgresql.org/docs/current/libpq-ssl.html#LIBPQ-SSL-SSLMODE-STATEMENTS>`__ for the
list of possible values and their meanings. Defaults to ``disable``. In order to ensure that SSL is
used, this should be set to ``require``, ``verify-ca``, or ``verify-full``.

``ssl_root_cert``
=================

The location of the root certificate file to use for verifying the server's certificate. See the
`PostgreSQL documentation
<https://www.postgresql.org/docs/current/libpq-ssl.html#LIBQ-SSL-CERTIFICATES>`__ for more
information about certificate verification. Defaults to ``~/.postgresql/root.crt``.

**************
 ``security``
**************

Specifies security-related configuration settings.

``tls``
=======

Specifies configuration settings for :ref:`TLS <tls>`. TLS is enabled if certificate and key files
are both specified.

``cert``
========

Certificate file to use for serving TLS.

``key``
=======

Key file to use for serving TLS.

``ssh``
=======

Specifies configuration settings for SSH.

``rsa_key_size``
================

Number of bits to use when generating RSA keys for SSH for tasks. Maximum size is 16384.

``key_type``
============

Specifies the crypto system for SSH. Currently accepts ``RSA``, ``ECDSA`` or ``ED25519``.

``authz``
=========

Authorization settings.

``type``
========

Authorization system to use. Defaults to ``basic``. See :ref:`RBAC docs <rbac>` for further info.

``rbac_ui_enabled``
===================

Whether to enable RBAC in WebUI and CLI. When ``type`` is ``rbac``, defaults ``true``, otherwise
``false``.

``workspace_creator_assign_role``
=================================

Assign a role to the user on workspace creation.

``strict_job_queue_control``
============================

Restrict reordering of existing jobs through job queue to users with
`PERMISSION_TYPE_CONTROL_STRICT_JOB_QUEUE`. Requires Determined Enterprise Edition. Defaults to
``false``.

``enabled``
===========

Whether this feature is enabled. Defaults to ``true``.

``role_id``
===========

Integer identifier of a role to be assigned. Defaults to ``2``, which is the role id of
``WorkspaceAdmin`` role.

``initial_user_password``
=========================

Initial password for the built-in ``determined`` and ``admin`` users. Applies on first launch when a
cluster's database is bootstrapped, otherwise it is ignored.

``token``
=========

Applies only to Determined Enterprise Edition. Defines default and maximum lifespan settings for
access tokens. These settings allow administrators to control how long access tokens can remain
valid, enhancing security while supporting automation.

-  ``default_lifespan_days``: Specifies the default lifespan (in days) for new access tokens.
   Defaults to 30 days.
-  ``max_lifespan_days``: Specifies the maximum allowed lifespan (in days) for access tokens.
   Setting this to ``-1`` allows for an infinite token lifespan. Defaults to ``-1``.

``session_cookie``
==================

Configures the ``auth`` cookie that holds a browser's session. The master sets it when a user signs
in to the WebUI; it is ``HttpOnly`` and ``SameSite=Lax``.

-  ``secure``: Whether the cookie is marked ``Secure``, so that browsers send it only over HTTPS.
   One of ``auto``, ``always``, or ``never``. With ``auto``, the cookie is ``Secure`` when the
   request that sets it arrived over HTTPS: the master serves TLS itself, or a reverse proxy listed
   in ``trusted_proxies`` sets ``X-Forwarded-Proto`` to ``https``. Set ``always`` when browsers
   reach the master only over HTTPS through a reverse proxy that forwards plain HTTP and is not
   listed in ``trusted_proxies``. Defaults to ``auto``.

``csrf``
========

Configures the check that requests relying on the session cookie come from the master's own pages.
The master applies it to requests with any method but ``GET``, ``HEAD``, and ``OPTIONS``, and to
WebSocket connections, unless they carry an ``Authorization: Bearer`` header, as the CLI, the Python
SDK, and tasks do. Signing in and signing out, which set and remove the cookie, are checked whatever
their headers. It accepts a request when the browser's ``Sec-Fetch-Site`` header is ``same-origin``
or ``none``. Browsers send that header only over HTTPS and to ``localhost``; without it, the host
and port in the ``Origin`` header must match the request's ``Host`` header, or the
``X-Forwarded-Host`` header from a proxy listed in ``trusted_proxies``. Requests with neither header
do not come from a browser page and pass. The master refuses other requests with ``403 Forbidden``
and logs a warning with the headers it saw.

-  ``trusted_origins``: A list of other origins, written as ``scheme://host[:port]``, whose pages
   the master also accepts such requests from. Add the address that users reach the master at when a
   reverse proxy in front of it forwards plain HTTP and changes the ``Host`` header, or drops its
   port, for example ``http://determined.example.com:8080``. Defaults to an empty list. This list
   does not apply to the master's WebSocket endpoints, which accept an ``Origin`` header only when
   it names the host in the ``Host`` header, so a reverse proxy should forward ``Host`` unchanged.

``trusted_proxies``
===================

A list of IP addresses or CIDR ranges of the reverse proxies in front of the master. The master
believes the ``X-Forwarded-Proto`` and ``X-Forwarded-Host`` headers only in requests from these
peers, since any client can send them. List only proxies that set both headers themselves, replacing
what clients send, and not an address that also passes connections through unchanged, such as an
nginx ``stream`` port. Defaults to an empty list, which ignores both headers.

**************
 ``webhooks``
**************

Specifies configuration settings related to webhooks.

``signing_key``: The key used to sign outgoing webhooks. ``base_url``: The URL users use to access
Determined, for generating hyperlinks.

***************
 ``telemetry``
***************

Specifies configuration settings related to telemetry collection and tracing.

``enabled``
===========

Whether to collect and report anonymous information about the usage of this Determined cluster. See
:ref:`telemetry` for details on what kinds of information are reported. Defaults to ``true``.

``otel_enabled``
================

Whether OpenTelemetry is enabled. Defaults to ``false``.

``otel_endpoint``
=================

OpenTelemetry endpoint to use. Defaults to ``localhost:4317``.

.. _master-config-observability:

*******************
 ``observability``
*******************

Configures the Prometheus monitoring routes. See :ref:`Prometheus <prometheus>` for details.

``enable_prometheus``
=====================

Whether Prometheus endpoints are present. Defaults to ``true``.

``task_mapping_delay``
======================

How long an allocation runs before the master exports its task mappings on
``/prom/det-state-metrics``: allocation to task, container to allocation, container to runtime
container ID, and GPU to container. The time counts from when the allocation's containers start,
including image pulls, and a master restart does not reset it. Metrics from an allocation's first
``task_mapping_delay`` are not attributed to its task, in the WebUI or in Grafana, so an allocation
that ends sooner has none. The mappings are removed when the allocation stops. Write ``0s`` to
export them from the start. Defaults to ``5m``.

.. _master-config-shell-terminal:

********************
 ``shell_terminal``
********************

Configures the terminals that users open in their shells from the WebUI (see
:ref:`shell-web-terminal`). The master serves them on ``/ws/shells/<shell ID>/terminal``: it
connects to the shell's SSH server with the shell's own key and relays the terminal to the browser
over a WebSocket. To turn the terminals off, add ``-shell_terminal`` to ``feature_switches``.

``allow_admin``
===============

Whether administrators can open terminals in other users' shells. The user who started a shell can
always open terminals in it. No other permission, including the ``Editor`` role of RBAC, allows it.
Defaults to ``true``.

``max_sessions_per_user``
=========================

The number of terminals that one user can have open at the same time. Defaults to ``8``.

``max_sessions``
================

The number of terminals that all users together can have open at the same time. Defaults to
``256``.

``idle_timeout``
================

How long a terminal can go without input or output before the master closes it, as a duration
string such as ``30m``. ``0s`` turns the timeout off. Defaults to ``1h``.

``max_session_duration``
========================

How long a terminal can stay open. A terminal also closes when the login session that opened it
expires. Defaults to ``24h``.

``recheck_interval``
====================

How often the master checks that the login session of an open terminal is still valid and that its
user may still use the shell. Terminals close after the user signs out, the user's token is revoked
or expires, the user is deactivated, or an administrator loses administrator rights. Between
``1s`` and ``5m``. Defaults to ``1m``.

``trusted_proxies``
===================

IP addresses or CIDR ranges of reverse proxies that set the ``X-Real-IP`` header. The master logs
every terminal session with the client's address: the ``X-Real-IP`` header of a request from one of
these proxies, and the address of the connecting host otherwise. ``X-Forwarded-For`` is never used.
Defaults to an empty list.

Deployment notes:

-  The master accepts a terminal only from a page on its own origin: the WebSocket's ``Origin``
   header must match its ``Host`` header. A reverse proxy in front of the master must pass the
   ``Host`` header through (in nginx, ``proxy_set_header Host $host``, or ``$http_host`` when the
   site uses a port other than 443 or 80) and must forward WebSocket upgrades.

-  The master pings the browser every 30 seconds, which keeps idle terminals alive behind proxies
   with read timeouts of a minute or more. Raising the proxy's read timeout for the master (for
   example, ``proxy_read_timeout 3600s`` in nginx) adds a margin.

-  The terminal's SSH session ends at the master, so terminal input and output, including any
   passwords typed into it, travel between the browser and the master over the WebSocket. Serve
   the master over TLS, or allow only the TLS-terminating reverse proxy and the cluster's nodes to
   reach the master's port.

-  The origin check stops other sites, but not pages that the master itself serves. Task services
   under ``/proxy/``, such as shell services, TensorBoards and ``proxy_ports`` of commands and
   generic tasks, run on the master's origin. A page there that a user opens can act with that
   user's session, including opening terminals in the user's shells, and, for an administrator, in
   other users' shells. Open task services only from users you trust, and consider setting
   ``allow_admin`` to ``false``.

.. _master-config-resource-pool-access:

**************************
 ``resource_pool_access``
**************************

Configures what users see of the resource pools that they may not use. See :doc:`resource pool
access </maintenance/resource-pool-access>`.

``hide_unusable_pools``
=======================

Whether the resource pool list, ``GET /api/v1/resource-pools``, leaves out the pools that the
requesting user may not use, and with it the WebUI, the CLI, and the SDK. When ``false``, the list
shows every pool with ``usable``, whether the user passes the pool's access control. Submissions to
a pool that the user may not use are refused either way. Defaults to ``false``.

.. _master-config-interactive:

*****************
 ``interactive``
*****************

Configures what the master provides to interactive tasks.

``code_server``
===============

The code-server releases that the master serves to tasks on ``/det/code-server/<version>/<file>``,
for the ``vscode`` service of shells (see :ref:`vscode-browser`). ``<file>`` is
``code-server-<version>-linux-<arch>.tar.gz`` or that name followed by ``.sha256``, for the
architectures ``amd64`` and ``arm64``. Requests need the session of any user, sent as a bearer token
or in the session cookie; a task may instead send its allocation token, ``DET_SESSION_TOKEN``, as a
bearer token. Without this section, the master serves no code-server files. With it, a new shell
runs the ``vscode`` service by default unless its configuration or template sets ``enabled: false``
(see :ref:`shell-services`).

Shells keep the releases that they download, extracted, in a cache of their own, which an
administrator shares across users by mounting a directory at ``/var/cache/determined/code-server``
in task containers (see :ref:`vscode-keep`); it is not ``dir``.

On the first request for a tarball of ``version`` that is not in ``dir``, the master downloads it
from ``url_template``, checks it against ``sha256``, and stores it in ``dir`` together with a
``.sha256`` file in the format of ``sha256sum``. Requests that arrive during the download wait for
it. A failed download, or one whose checksum differs from ``sha256``, is answered with ``502`` and
leaves nothing in ``dir``, and the next request downloads again.

.. code:: yaml

   interactive:
     code_server:
       version: 4.144.0
       dir: /var/cache/determined/code-server

``version``
-----------

The code-server release that the master downloads, as ``<major>.<minor>.<patch>``. Required. The
master downloads only this release, and tarballs of earlier releases left in ``dir`` stay available
to the tasks that use them. Requests for other releases that are not in ``dir`` are answered with
``404``. The ``vscode`` service supports code-server 4.14.1 and later.

``dir``
-------

The absolute path of the directory that holds the tarballs and their ``.sha256`` files. Required.
The master creates it when it starts, and does not start if it cannot. It must be able to write
files there.

``url_template``
----------------

The URL to download a tarball from, with the placeholders ``{version}`` and ``{arch}``. An ``http``
or ``https`` URL without credentials, such as that of a mirror. Defaults to the release on GitHub,
``https://github.com/coder/code-server/releases/download/v{version}/code-server-{version}-linux-{arch}.tar.gz``.

``sha256``
----------

The SHA-256 of the tarball of ``version`` for each architecture, as a map from ``amd64`` and
``arm64`` to 64 hexadecimal characters. Optional. The master serves no tarball of ``version`` for an
architecture listed here whose checksum differs, whether it downloaded the tarball or an
administrator placed it in ``dir``.

Deployment notes:

-  The master downloads through the proxy set in its own environment, ``HTTPS_PROXY``,
   ``HTTP_PROXY`` and ``NO_PROXY``; for a master in a container, the container's environment. Tasks
   download from the master and need no internet access.

-  For a master in a container, mount a volume at ``dir``, so that the tarballs outlive the
   container.

-  An administrator may place the tarball in ``dir`` instead, for example on a master without
   internet access, under its release name ``code-server-<version>-linux-<arch>.tar.gz``. The master
   serves it without downloading and writes its ``.sha256`` file on the first request, and again
   after the tarball changes. It never deletes a tarball that it did not download.

-  A task uses the ``version`` that was configured when it was created. Before changing ``version``,
   make sure that the tarball of the release that running and queued tasks use is in ``dir`` for
   each architecture in use: the master downloads the configured release when a task first asks for
   it, and the file can also be placed there. Leave it in ``dir`` while tasks use it.

*************
 ``logging``
*************

Specifies configuration settings for the logging backend for trial logs.

``type: default``
=================

Trial logs are shipped to the master and stored in Postgres. If nothing is set, this is the default.

``type: elastic``
=================

Trial logs are shipped to the Elasticsearch cluster described by the configuration settings in the
section.

``host``
--------

Hostname or IP address for the cluster.

``port``
--------

Port for the cluster.

``security``
------------

Security-related configuration settings.

``username``
^^^^^^^^^^^^

   Username to use when accessing the cluster.

``password``
^^^^^^^^^^^^

   Password to use when accessing the cluster.

``tls``
^^^^^^^

   TLS-related configuration settings.

   -  ``enabled``: Enable TLS.

   -  ``skip_verify``: Skip server certificate verification.

   -  ``certificate``: Path to a file containing the cluster's TLS certificate. Only needed if the
      certificate is not signed by a well-known CA; cannot be specified if ``skip_verify`` is
      enabled.

**********************
 ``retention_policy``
**********************

Specifies configuration settings for the retention of trial logs.

.. note::

   When applying a retention policy to a long-running cluster for the first time, there may be
   temporary performance impacts while the database cleans up relevant task logs. For this reason,
   you should consider configuring the retention policy to trigger outside of peak working hours.
   Retention policy logs can be found at the trace level.

``log_retention_days``
======================

Number of days to retain logs for by default. This can be overridden on a per-experiment basis in
the :ref:`experiment configuration <log-retention-days>`. Values should be between ``-1`` and
``32767``. The default value is ``-1``, retaining logs indefinitely. If set to ``0``, logs will be
deleted during the next cleanup.

``schedule``
============

Schedule for cleaning up logs. Can be provided as a cron expression or a duration string. If this
value is not set, ``det task cleanup-logs`` can be called to manually run retention.

For example, to schedule cleanup for midnight every day:

   .. code:: yaml

      retention_policy:
        log_retention_days: 90
        schedule: "0 0 * * *"

or to schedule cleanup every 24 hours from start:

   .. code:: yaml

      retention_policy:
        log_retention_days: 90
        schedule: "24h"

**********
 ``scim``
**********

Applies only to Determined Enterprise Edition. Specifies whether the SCIM service is enabled and the
credentials for clients to use it.

See also: :ref:`remote user <remote-users>` management.

For example:

   .. code:: yaml

      scim:
          enabled: true
          auth:
            type: basic
            username: determined
            password: password
        saml:
          enabled: true
          provider: "Okta"
          idp_recipient_url: "http://xx.xxx.xxx.xx:8080/saml/sso"
          idp_sso_url: "https://xxx/xxx/xxx0000/sso/saml/"
          idp_sso_descriptor_url: "http://www.okta.com/xxx000"
          idp_metadata_path: "https://myorg.okta.com/app/.../sso/saml/metadata"

``enabled``
===========

Whether to enable SCIM. Defaults to ``false``.

``auth``
========

The configuration for authenticating SCIM requests.

``type``
--------

The authentication type to use. Either ``"basic"`` (for HTTP basic authentication) or ``"oauth"``
(for :ref:`OAuth 2.0 <oauth>`).

``username``
------------

The username for HTTP basic authentication (only allowed with ``type: basic``).

``password``
------------

The password for HTTP basic authentication (only allowed with ``type: basic``).

.. _master-config-oidc:

**********
 ``oidc``
**********

Applies only to Determined Enterprise Edition. The OIDC (OpenID Connect) configuration allows
administrators to integrate an OIDC provider such as Okta for authentication in Determined and is
used for :ref:`remote user <remote-users>` management.

   For example:

   .. code:: yaml

      oidc:
          enabled: true
          provider: "Okta"
          client_id: "xx0xx0"
          client_secret: "xx0xx0"
          idp_recipient_url: "https://determined.example.com/saml/sso"
          idp_sso_url: "https://dev-00000000.okta.com"
          authentication_claim: "string"
          scim_authentication_attribute: "string"
          auto_provision_users: true
          groups_attribute_name: "XYZ"
          display_name_attribute_name: "XYZ"
          agent_uid_attribute_name: "string"
          agent_gid_attribute_name: "string"
          agent_user_name_attribute_name: "string"
          agent_group_name_attribute_name: "string"
          always_redirect: true
          exclude_groups_scope: false

``enabled``
===========

Whether to enable OIDC authentication. Defaults to ``false``.

``provider``
============

The name of the OIDC provider. Officially supported: "okta".

``client_id``
=============

The client identifier provided by the OIDC provider.

``client-secret``
=================

The client secret provided by the OIDC provider. This should be kept confidential.

``idp_recipient_url``
=====================

The URL where your IdP sends OIDC assertions.

``idp_sso_url``
===============

The Single Sign-On (SSO) URL provided by the OIDC provider.

``authentication_claim``
========================

The claim used for authentication in OIDC. This parameter specifies the unique identifier for the
user.

-  Set to ``email`` by default, assuming that email addresses are unique to users.

.. important::

   Enforcing uniqueness constraints can help avoid potential conflicts. In other words, the
   ``authentication_claim`` parameter value should be unique for each user. It is recommended to
   leave it as the default (``email``) for uniqueness. Other fields like ``username`` or
   ``given_name`` may not be unique between users.

``scim_authentication_attribute``
=================================

The attribute used for SCIM authentication.

``auto_provision_users``
========================

Determines if users should be automatically created in Determined upon successful OIDC authentication.
   -  ``true``: Automatic user provisioning is enabled.
   -  ``false``: Automatic user provisioning is disabled.

``groups_attribute_name``
=========================

The name of the attribute passed in through the claim that specifies group memberships in OIDC.

``display_name_attribute_name``
===============================

The name of the attribute passed in through the claim from the OIDC provider used to set the user's
display name in Determined.

``agent_uid_attribute_name``
============================

The name of the attribute passed in through the claim from the OIDC provider used to set a unique
numeric ID for user.

``agent_gid_attribute_name``
============================

The name of the attribute passed in through the claim from the OIDC provider used to set a unique
numeric ID for group.

``agent_user_name_attribute_name``
==================================

The name of the attribute passed in through the claim from the OIDC provider used to set a unique
name for user.

``agent_group_name_attribute_name``
===================================

The name of the attribute passed in through the claim from the OIDC provider used to set a unique
name for group.

``always_redirect``
===================

Specifies if this OIDC provider should be used for authentication, bypassing the standard Determined
sign-in page. This redirection persists unless the user explicitly signs out within the WebUI. If an
SSO user attempts to use an expired session token, they are directly redirected to the SSO provider
and returned to the requested page after authentication.

``exclude_groups_scope``
========================

Specifies if the groups scope should be excluded for this OIDC provider. For most OIDC providers
such as Okta, this should be false (or blank) if you'd like to provision group memberships. But for
some providers such as Azure, that do not support groups scope, this should be set to true.

.. _master-config-saml:

**********
 ``saml``
**********

Applies only to Determined Enterprise Edition. The SAML (Security Assertion Markup Language)
configuration allows administrators to integrate a SAML provider such as Okta for authentication in
Determined and is used for :ref:`remote user <remote-users>` management.

For example:

   .. code:: yaml

      saml:
          enabled: true
          provider: "Okta"
          idp_recipient_url: "https://determined.example.com/saml/sso"
          idp_sso_url: "https://myorg.okta.com/app/.../sso/saml"
          idp_metadata_url: "https://myorg.okta.com/app/.../sso/saml/metadata"
          auto_provision_users: true
          groups_attribute_name: "groups"
          display_name_attribute_name: "disp_name"
          agent_uid_attribute_name: "user_id_name"
          agent_gid_attribute_name: "group_id_name"
          agent_user_name_attribute_name: "agent_user_name"
          agent_group_name_attribute_name: "agent_group_name"
          always_redirect: true

``enabled``
===========

Whether to enable SAML SSO. Defaults to ``false``.

``provider``
============

The name of the IdP. Currently (officially) supported: "okta".

``idp_recipient_url``
=====================

The URL where your IdP sends SAML assertions.

``idp_sso_url``
===============

The Single Sign-On (SSO) URL provided by the SAML provider.

``idp_sso_descriptor_url``
==========================

An IdP-provided URL, also known as IdP issuer. It is an identifier for the IdP that issues the SAML
requests and responses.

``idp_metadata_url``
====================

An IdP-provided URL for obtaining IdP metadata, such as certificates and keys.

``auto_provision_users``
========================

Determines if users should be automatically created in Determined upon successful SAML authentication.
   -  ``true``: Automatic user provisioning is enabled.
   -  ``false``: Automatic user provisioning is disabled.

``groups_attribute_name``
=========================

The claim name that specifies group memberships in SAML.

``display_name_attribute_name``
===============================

The claim name from the SAML provider used to set the user's display name in Determined.

``agent_uid_attribute_name``
============================

The name of the attribute passed in through the claim from the SAML provider used to set a unique
numeric ID for user.

``agent_gid_attribute_name``
============================

The name of the attribute passed in through the claim from the SAML provider used to set a unique
numeric ID for group.

``agent_user_name_attribute_name``
==================================

The name of the attribute passed in through the claim from the SAML provider used to set a unique
name for user.

``agent_group_name_attribute_name``
===================================

The name of the attribute passed in through the claim from the SAML provider used to set a unique
name for group.

``always_redirect``
===================

Specifies if this SAML provider should be used for authentication, bypassing the standard Determined
sign-in page. This redirection persists unless the user explicitly signs out within the WebUI. If a
SSO user attempts to use an expired session token, they are directly redirected to the SAML provider
and returned to the requested page after authentication.

********************
 ``reserved_ports``
********************

Determined makes use of certain ports for inter-process communication, however this may cause
conflicts with other software. If such conflicts arise, list here any ports that Determined should
not use. Here is an example:

.. code:: yaml

   reserved_ports:
     - 12350
     - 12351

For reference, Determined allocates ports in the following ranges:

-  12350 and up.
-  12360 and up.
-  12365 and up.
-  29400 and up.

The number of ports active in each range will vary with time, depending on activity in the
Determined master.
